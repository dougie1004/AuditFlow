import scenarioCopy from '../content/scenarios.ko.json';
import phrases from '../content/audit-copy.ko.json';

// Stored codes and original audit records stay unchanged; translate only their display.
const statuses: Record<string, string> = {
  reviewing: '검토 중', 'pending signature': '최종 승인 대기',
  'pending remediation': '조치 대기', 'processed (auto-dismissed)': '자동 제외',
  'processed (unclassified:norule)': '적용할 점검 기준 없음',
  satisfactory: '양호', 'needs improvement': '개선 필요',
  open: '검토 전', pending: '검토 대기', in_review: '검토 중', 'in review': '검토 중',
  'in progress': '진행 중', in_progress: '진행 중', deferred: '보류', escalated: '책임자 검토 요청',
  confirmed: '확인 완료', accepted: '검토 대상', dismissed: '검토 제외', rejected: '반려',
  answered: '답변 완료', resolved: '처리 완료', closed: '종료', sealed: '최종 승인 완료',
  planning: '준비', fieldwork: '자료 검토 중', reporting: '보고서 작성 중', completed: '완료',
  active: '사용 중', inactive: '사용 안 함', draft: '작성 중', analyzing: '점검 중',
  analyzed: '점검 완료', ingested: '저장 완료', stored: '저장 완료', failed: '처리 실패',
  processing: '처리 중', concluded: '검토 완료', needs_evidence: '추가 자료 필요',
  needsevidence: '추가 자료 필요', 'false positive': '확인 결과 문제 없음',
};
const risks: Record<string, string> = {
  critical: '매우 높음', high: '높음', medium: '보통', moderate: '보통', low: '낮음',
  alert: '주의', info: '참고',
  normal: '보통', watch: '주의', stable: '안정', clean: '특이사항 없음', unknown: '미평가',
};
const categories: Record<string, string> = {
  'General Compliance': '일반 규정 준수',
  Procurement: '구매', 'Sales/AR': '매출·매출채권', Inventory: '재고',
  'HR/Payroll': '인사·급여', 'Finance/Accounting': '재무·회계', 'Expense/Travel': '경비·출장',
  'Production/Quality': '생산·품질', 'IT/Security': 'IT·보안', 'Compliance/Legal': '준법·법무',
  'Corp Card': '법인카드', 'Anti-Bribery': '부패 방지', AML: '자금세탁 방지',
  'Revenue/Accounting': '매출 회계', 'Supply Chain': '구매·공급망', 'IT Security': 'IT·보안',
  ESG: '환경·사회·지배구조', Finance: '자금', 'Ledger-Only': '일반 전표',
  Ledger: '일반 전표', Expense: '경비', LEDGER: '전표 원장', POLICY: '사내 규정',
  EMAIL: '이메일', DOC: '문서', DATA: '자료', OTHER: '기타', COMMUNICATION: '대화 기록',
  DOCUMENT: '문서', SYSTEM: '시스템', VENDOR: '거래처', ALL: '전체',
  FSC: '자금·회계', HR: '인사·노무', TRE: '재무', EXP: '경비·지출', STP: '구매',
  OTC: '판매·채권', ITG: 'IT 관리', TAX: '세무', LEG: '법무·준법',
};
const origins: Record<string, string> = {
  '시스템 마스터': '기본 제공', 'Ledger-Only Case': '전표 점검 기준',
  'AI Discovery': 'AI가 제안한 기준', 'User Defined': '직접 등록',
  '기타/사용자정의': '직접 등록',
};
export const statusLabel = (value: unknown): string => statuses[String(value ?? '').toLowerCase()] || String(value || '미지정');
export const riskLabel = (value: unknown): string => risks[String(value ?? '').toLowerCase()] || String(value || '미평가');
export const categoryLabel = (value: unknown): string => categories[String(value)] || String(value || '미분류');
export const originLabel = (value: unknown): string => origins[String(value)] || String(value || '등록 경로 미확인');
export const plainAuditText = (value: unknown): string => phrases.reduce((text, [from, to]) => text.split(from).join(to), String(value ?? '')).replace(/₩([\d,.]+)원/g, '$1원');
const criteria = scenarioCopy as Record<string, { name: string; description: string }>;
export const scenarioName = (id: string, fallback: string): string => criteria[id]?.name || plainAuditText(fallback);
export const scenarioDescription = (id: string, fallback: string): string => criteria[id]?.description || plainAuditText(fallback);

export function userError(value: unknown): string {
  const detail = String(value ?? '').replace(/^Error:\s*/, '');
  if (/UNIQUE constraint/i.test(detail)) return '같은 번호로 등록된 항목이 있습니다. 이름이나 구분 번호를 바꿔 주세요.';
  if (/FOREIGN KEY|SQLITE_BUSY|database is locked/i.test(detail)) return '다른 작업을 처리하고 있습니다. 잠시 후 다시 시도해 주세요.';
  if (/file not found|no such file|cannot find.*file/i.test(detail)) return '파일을 찾지 못했습니다. 파일이 이동되거나 삭제됐는지 확인해 주세요.';
  if (/network|fetch|HTTP 5\d\d/i.test(detail)) return '서버에 연결하지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.';
  return /[가-힣]/.test(detail) ? detail : '작업을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

export function readableReport(value: string): string {
  const summaryNotes = [
    '자료에서 추가로 확인할 항목과 담당자의 소명 답변을 정리했습니다. AI 해설은 포함하지 않았습니다.',
    '자료에서 추가로 확인할 항목과 담당자의 소명 답변을 정리했습니다.',
    '점검 결과와 소명 답변을 정리했습니다.',
  ];
  let text = plainAuditText(value);
  // Remove only the generator's fixed summary paragraph; preserve user answers.
  for (const note of summaryNotes) {
    text = text.replace(`## 점검 결과 요약\n\n${note}\n\n`, '## 점검 결과 요약\n\n');
  }
  const footer = '\n## 보고서를 읽기 전에\n\n검토 목록에 올랐다는 이유만으로 위반이나 부정행위가 확정되는 것은 아닙니다. 소명 답변의 사실 여부와 조치 결과는 감사 담당자가 직접 확인해야 합니다. 이 보고서는 관련 법규 준수를 인증하거나 모든 문제를 찾아냈음을 보장하지 않습니다.';
  if (text.trimEnd().endsWith(footer)) text = text.trimEnd().slice(0, -footer.length) + '\n';
  return text.replace(/작성 기준: ([^\n]+)/g, (original, dateText: string) => {
    const date = new Date(dateText);
    return Number.isNaN(date.getTime()) ? original : `작성일: ${new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(date)} (한국 시간)`;
  });
}

const parameterNames: Record<string, string> = {
  lookback_window_days: '전표 비교 기간 (일)', threshold_ratio: '승인 한도 대비 비교 비율',
  market_price_deviation_ratio: '기준 가격 대비 초과 비율', split_time_window_minutes: '결제 비교 간격 (분)',
  split_count_threshold: '비교할 최소 결제 횟수', night_start_time: '심야 사용 시작 시각',
  weekend_monitoring: '주말 거래 점검', ping_pong_time_window_hours: '자금 이동 비교 기간 (시간)',
};
export const parameterLabel = (key: string): string => parameterNames[key] || key;

// SQLite timestamps without a timezone are stored in UTC.
export function displayDateTime(value: string | null | undefined): string {
  if (!value) return '날짜 미기록';
  const text = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}
