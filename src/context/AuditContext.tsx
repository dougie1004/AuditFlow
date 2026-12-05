import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { safeInvoke } from '../lib/tauri-bridge';
import { AuditIssue, AuditProject } from '../types';

interface Message {
    role: "bot" | "user";
    content: string;
    type?: "standard" | "management" | "search";
}

interface WorkspaceState {
    activeTab: 'explorer' | 'queue' | 'financials';
    role: 'Auditor' | 'Reviewer';
    currentSessionId: string | null;
}

interface AuditState {
    department: string;
    files: any[];
    findings: AuditIssue[];
    isInitialized: boolean;
    currentProjectId: string | null;
    cardData: any[]; // [CRITICAL] Corporate card transaction data session
    dataType: 'general' | 'card' | 'mixed'; // Track data source type
    uploadStep: number;
    isMasked: boolean;
    // [EPHEMERAL UI STATE]
    aiChatHistory: Message[];
    workspaceState: WorkspaceState;
}

interface AuditContextType {
    state: AuditState;
    setState: React.Dispatch<React.SetStateAction<AuditState>>;
    startNewAudit: (dept: string) => string;
    hydrateProject: (projectId: string) => Promise<boolean>;
}

const AuditContext = createContext<AuditContextType | undefined>(undefined);

const INITIAL_WORKSPACE_STATE: WorkspaceState = {
    activeTab: 'explorer',
    role: 'Auditor',
    currentSessionId: null
};

const INITIAL_AI_CHAT: Message[] = [
    {
        role: "bot",
        content: "안녕하세요. 확인할 거래를 찾거나 보고할 내용을 정리할 수 있습니다. 자료에서 궁금한 점을 질문해 주세요."
    }
];

export const AuditProvider = ({ children, projectId }: { children: React.ReactNode; projectId: string | null }) => {
    const [state, setState] = useState<AuditState>({
        department: '',
        files: [],
        findings: [],
        isInitialized: true,
        currentProjectId: null,
        cardData: [],
        dataType: 'general',
        uploadStep: 1,
        isMasked: false,
        aiChatHistory: INITIAL_AI_CHAT,
        workspaceState: INITIAL_WORKSPACE_STATE
    });

    const startNewAudit = (dept: string) => {
        const newId = `PRJ-${Date.now()}`;
        setState(prev => ({
            ...prev,
            department: dept,
            files: [],
            findings: [],
            isInitialized: true,
            currentProjectId: newId,
            cardData: [],
            dataType: 'general',
            uploadStep: 1,
            isMasked: false,
            // Keep AI chat history if user wants, or reset? Let's keep it but maybe reset workspace
            workspaceState: INITIAL_WORKSPACE_STATE
        }));
        return newId;
    };

    const hydrationVersion = useRef(0);
    const hydrateProject = async (projectId: string) => {
        const version = ++hydrationVersion.current;
        setState(prev => ({ ...prev, files: [], findings: [], cardData: [], department: '',
            currentProjectId: projectId, uploadStep: 1, isMasked: false,
            aiChatHistory: INITIAL_AI_CHAT, workspaceState: INITIAL_WORKSPACE_STATE }));
        try {
            // [FIX] Even if 0 issues, we should be able to load the project session
            const [projects, issues, files] = await Promise.all([
                safeInvoke('get_audit_projects') as Promise<any[]>,
                safeInvoke('get_audit_issues', { projectType: projectId }) as Promise<any[]>,
                safeInvoke('get_files_by_type', { projectType: projectId }) as Promise<any[]>
            ]);

            if (version !== hydrationVersion.current) return false;
            const project = projects.find(p => p.id === projectId);

            if (project) {
                setState(prev => ({
                    ...prev,
                    department: project.title || 'Unknown',
                    files: (files || []).map(file => {
                        const path = file.file_path || file.path;
                        const name = file.file_name || file.name;
                        const ext = name?.split('.').pop()?.toLowerCase() || '';
                        return { ...file, path, name, ext, preview: [],
                            isTable: ['csv', 'xls', 'xlsx', 'log'].includes(ext), activeSheetIdx: 0, persisted: true };
                    }),
                    findings: issues || [],
                    isInitialized: true,
                    currentProjectId: projectId,
                    cardData: [],
                    dataType: 'general',
                    uploadStep: files && files.length > 0 ? 2 : 1,
                    isMasked: false,
                }));
                console.log(`>>> [Session] Hydrated project ${projectId} with ${files.length} files and ${issues.length} findings.`);
                return true;
            }
            console.warn(`>>> [Session] Project ${projectId} not found in database.`);
            return false;
        } catch (error) {
            console.error("Hydration failed:", error);
            return false;
        }
    };

    useEffect(() => {
        if (projectId) void hydrateProject(projectId);
        else {
            hydrationVersion.current++;
            setState(prev => ({ ...prev, currentProjectId: null, department: '', files: [], findings: [],
                cardData: [], uploadStep: 1, isMasked: false, aiChatHistory: INITIAL_AI_CHAT,
                workspaceState: INITIAL_WORKSPACE_STATE }));
        }
        return () => { hydrationVersion.current++; };
    }, [projectId]);

    return (
        <AuditContext.Provider value={{ state, setState, startNewAudit, hydrateProject }}>
            {children}
        </AuditContext.Provider>
    );
};

export const useAudit = () => {
    const context = useContext(AuditContext);
    if (!context) throw new Error("useAudit must be used within AuditProvider");
    return context;
};
