import { motion } from 'framer-motion';
import { Zap, ShieldCheck, Users, Globe, ArrowRight, Sparkles } from 'lucide-react';

const PricingTeaser = () => {
    return (
        <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 bg-gradient-to-br from-indigo-900/40 via-slate-900/60 to-blue-900/40 border border-indigo-500/30 rounded-[40px] p-8 relative overflow-hidden group shadow-2xl"
        >
            {/* Background Decorative Elements */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 blur-[80px] rounded-full -mr-32 -mt-32 group-hover:bg-blue-500/20 transition-all duration-700" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-indigo-500/10 blur-[60px] rounded-full -ml-24 -mb-24" />
            
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="space-y-4 max-w-xl">
                    <div className="flex items-center gap-2 px-3 py-1 bg-indigo-500/20 border border-indigo-500/30 rounded-full w-fit">
                        <Sparkles size={12} className="text-indigo-400 animate-pulse" />
                        <span className="text-[10px] font-black text-indigo-300 uppercase tracking-widest">조직에 맞는 요금제</span>
                    </div>
                    
                    <h2 className="text-3xl font-black text-white tracking-tighter leading-tight italic uppercase">
                        AuditFlow <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400">PRO</span>  요금제를 살펴보세요
                    </h2>
                    
                    <p className="text-sm text-slate-400 font-medium leading-relaxed">
                        
                        감사 대상 관리, 팀원 간 검토와 승인, 상세한 
                        <span className="text-white mx-1">AI 분석</span>  기능이 필요한 조직을 위한 요금제를 안내합니다.
                    </p>
                    
                    <div className="grid grid-cols-2 gap-4 pt-2">
                        {[
                            { icon: Globe, text: "감사 대상 추가 관리" },
                            { icon: Users, text: "팀원 검토와 승인" },
                            { icon: ShieldCheck, text: "내부통제 점검 지원" },
                            { icon: Zap, text: "AI 상세 분석" },
                        ].map((feat, i) => (
                            <div key={i} className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full bg-indigo-500/10 flex items-center justify-center">
                                    <feat.icon size={10} className="text-indigo-400" />
                                </div>
                                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-tight">{feat.text}</span>
                            </div>
                        ))}
                    </div>
                </div>
                
                <div className="shrink-0 flex flex-col items-center gap-4">
                    <div className="text-center">
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">기본 요금제</p>
                        <p className="text-4xl font-black text-white italic tracking-tighter">
                            ₩990,000 <span className="text-sm text-slate-500 not-italic">/ 월</span>
                        </p>
                    </div>
                    
                    <button className="px-8 py-4 bg-white text-indigo-900 font-black text-xs uppercase tracking-[0.2em] rounded-2xl hover:bg-indigo-50 transition-all shadow-[0_10px_30px_rgba(255,255,255,0.1)] active:scale-95 flex items-center gap-3 group/btn">
                        
                        도입 상담 문의
                        <ArrowRight size={14} className="group-hover/btn:translate-x-1 transition-transform" />
                    </button>
                    
                    <p className="text-[9px] text-slate-500 font-bold uppercase tracking-tighter">
                        
                        도입 지원 범위는 상담 시 확인해 주세요.
                    </p>
                </div>
            </div>
        </motion.div>
    );
};

export default PricingTeaser;
