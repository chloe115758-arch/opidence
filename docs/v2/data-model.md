# 데이터 구조 제안 (v2)

**제안이다.** Claude Code는 현재 DB(v1: transcripts, utterances, insights, evidence, analysis_runs, utterance_embeddings, search_runs)를 읽고, 이 제안과의 차이와 옮기는 방법을 계획에서 먼저 보여 준다. 모든 표는 RLS로 본인 프로젝트만 접근한다.

| 표 | 역할 | 주요 칸 |
|---|---|---|
| projects | 리서치 프로젝트 | owner_id, name, purpose |
| hypotheses | 가설 (최대 3) | project_id, position, text |
| sessions | 인터뷰 한 번(파일 하나) | project_id, source(text/audio), file_name, created_at |
| participants | 사람 | project_id, session_id, label(A, B…), display_name(가린 이름), age_band, job, frequency, memo, has_contact |
| utterances | 발언 (원문, 수정 불가) | session_id, participant_id(진행자는 null), utterance_id(A-03), seq, role, text |
| media | 발언 첨부 | utterance_pk, storage_path, kind(image/video) |
| interview_summaries | 인터뷰별 요약 | participant_id, sections(json), status(fresh/stale) |
| insights | 묶음 · Top 3 · 가설 밖 발견 | project_id, kind(cluster/discovery), title, summary, rank, status |
| hypothesis_results | 가설 판정 | hypothesis_id, verdict, summary, status |
| evidence | 근거 연결 | 대상(insight/hypothesis_result/persona/feature/conclusion), utterance_pk, stance(support/counter/mixed), status(verified/not_found/moderator) |
| personas | 페르소나 | project_id, method(goal/behavior/jtbd), body(json), status |
| features | MVP · 하면 좋은 기능 | project_id, tier(mvp/nice), position, title, reason, status |
| conclusions | 결론 | project_id, sections(json), status |
| result_versions | 바로 이전 버전 1개 | 대상, body(json), created_at |
| edits | 사람이 고친 표시 | 대상, edited_at (화면 배지 없이 확인 창 판단용) |
| analysis_runs, search_runs, transcription_runs | 실행 기록과 하루 한도 | v1 방식 유지 |

## 원칙
- utterances는 저장 뒤 수정 불가(v1과 같다). 가림은 저장 전에 한다.
- 근거 수는 participant 기준으로 센다(D-15).
- status가 stale이면 화면에 "다시 만들기 필요"(D-08, D-09).
