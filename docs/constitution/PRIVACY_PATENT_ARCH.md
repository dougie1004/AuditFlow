---
title: AuditFlow Privacy-First Hybrid Architecture (Patent Pending Strategy)
version: 1.0.0
last_updated: 2026-02-08
---

# AuditFlow Two-Tier "Zero-Trust" Evidence Architecture

## 1. 개요 (Abstract)
본 문서는 AuditFlow의 핵심 차별화 포인트인 **"로컬 원본 보존 / 클라우드 신호 처리"** 하이브리드 아키텍처를 정의한다. 이 구조는 기업의 민감 데이터(개인정보, 기밀문서)가 외부 AI 서버로 유출되는 것을 원천적으로 방지하며, LLM(거대언어모델)을 "내용 독해기"가 아닌 "패턴 분석기"로 활용하는 새로운 감사 패러다임을 제시한다.

## 2. 아키텍처 구조 (System Architecture)

### 🟦 Layer 1: Local Evidence Vault (보안 영역)
이 영역은 사용자(감사인)의 로컬 환경(On-Premise / Edge Device) 내에서만 동작하며, 물리적으로 외부망과 격리된 데이터 저장소다.

*   **저장 대상**:
    *   RAW Evidence Data (이메일 원문, 첨부파일, 메신저 대화록)
    *   Personally Identifiable Information (PII: 성명, 주민번호, 주소, 계좌번호)
    *   Sensitive Corporate Data (거래처 실명, 비밀 프로젝트 코드명)
*   **접근 권한**:
    *   오직 인증된 로컬 사용자(Auditor)만이 UI를 통해 "Click-to-Reveal" 방식으로 열람 가능.
    *   AI 엔진조차도 이 레이어의 원본에는 직접 접근할 수 없음.

### 🟨 Layer 2: Cloud Judgment Plane (추론 영역)
이 영역은 Google Gemini 등 외부 AI 엔진이 위치한 곳으로, 로컬에서 안전하게 가공된 "판단용 신호(Signals)"만을 수신한다.

#### 2.1. Cloud Transmission Protocol (Strict Whitelist)
클라우드로 전송되는 데이터 패킷(`AuditSignalPayload`)은 다음 필드만을 포함할 수 있다.

| 필드명 | 타입 | 설명 | 예시 | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| `evidence_id` | `String` | 로컬 원본참조용 해시 | `hash_xc92...` | 원본 추적용 Key |
| `audit_context` | `Struct` | 감사 메타데이터 | `{ "time": "23:00", "amount_tier": "HIGH" }` | 금액, 시간 등 수치정보 |
| `extracted_signals` | `Vec<String>` | 로컬 추출 리스크 태그 | `["gift_card", "split_payment"]` | **핵심 특허 포인트** |
| `masked_snippet` | `String` | 최소한의 문맥 (마스킹 필수) | `"Employee_A requested payment..."` | AI 문해력 보조용 |

#### 2.2. AI 절대 접근 금지 구역 (Negative Scope)
다음 정보는 어떠한 경우에도 클라우드 페이로드에 포함되어서는 안 된다. (컴파일러 레벨에서 차단 권장)

*   ❌ **Raw Text Corpus**: 이메일 본문 전체, 채팅 로그 원문.
*   ❌ **Unmasked PII**: 성명, 전화번호, 이메일 주소, 계좌번호.
*   ❌ **Corporate Secrets**: 거래처 실명, 프로젝트 코드명(복호화 불가능한 해시로만 허용).

## 3. 핵심 기술: Audit Signal Vector (ASV)
AuditFlow는 자연어(Natural Language)를 클라우드로 보내지 않고, 로컬에서 **'감사 신호 벡터(Audit Signal Vector)'**로 변환하여 전송한다.

> **"AI는 텍스트를 읽는 것이 아니라, 신호의 조합을 계산한다."**

```rust
// [PATENT CLAIM] The Structure of Audit Signal Vector
pub struct AuditSignalPayload {
    // 1. Identity is Hashed (Zero Knowledge)
    pub evidence_hash: String, 
    
    // 2. Content is Signalized (Vectorization)
    pub signal_vector: Vec<String>, // e.g. ["urgent", "weekend", "high_amount"]
    
    // 3. Context is Metadata (No Raw Text)
    pub meta_dimension: HashMap<String, String>, // e.g. "dept": "Sales"
}
```

## 4. 마스킹 및 보안 원칙 (Data Governance)

| 구분 | 처리 방식 | 담당 모듈 | 비고 |
| :--- | :--- | :--- | :--- |
| **Stage 1: Statutory** | **Hard Masking** | `file_utils::mask_statutory_pii` | 법적 필수 (주민번호, 카드번호). 100% 기계적 치환. |
| **Stage 2: Contextual** | **Signal Extraction** | `audit_engine::extract_audit_signals` | 맥락 분석. 키워드는 살리고 이름은 가림. |
| **Stage 3: Cloud Sync** | **Payload Filtering** | `ai_bridge::prepare_payload` | 클라우드 전송 전 최종 검문. Whitelist 필드만 허용. |

## 5. 특허 청구 가능 포인트 (Patent Claims)
1.  **이원화된 데이터 저장소**: 원본(Local)과 판단데이터(Cloud)의 물리적/논리적 분리 처리 장치.
2.  **로컬 신호 추출기 (Local Signal Extractor)**: 자연어를 클라우드로 보내지 않고 로컬에서 '감사 신호'로 변환하여 전송하는 전처리 프로세스.
3.  **역방향 검증 UI**: AI가 판단한 결과(Layer 2)를 클릭하면, 로컬의 원본(Layer 1)이 오버레이 되어 표시되는 보안 UI UX.

---
*Verified by Antigravity | AuditFlow Core Architecture Team*
