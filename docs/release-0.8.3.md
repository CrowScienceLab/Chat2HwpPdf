# 수식Chat to HWPX/PDF 0.8.3

- 확장 업데이트 후 기존 대화 탭에서도 최신 어댑터를 적용합니다. 아티팩트 안내, 공유 대화 제목, 역할 제목과 추론 블록 정리를 보강했습니다.
- 도우미를 찾을 수 없거나 확장 ID 연결이 거부되면 설치 안내를 엽니다. PDF 탭에서도 진행 중인 HWPX 작업의 실패를 확인할 수 있습니다.
- 창이 여러 개 열려 있어도 요청을 보낸 탭의 창에서 변환합니다. 준비 중 취소하면 이미지 대기와 스크롤을 정리한 뒤 다시 시작할 수 있습니다.
- MathML의 집합·논리 기호와 LaTeX의 배열, 관계 부정, 화살표와 위아래 표기를 편집 가능한 한글 수식으로 보존합니다. 배열의 행 간격과 일부 세부 정렬은 한글 수식 서식으로 근사합니다.
- 호환되는 도우미는 계속 사용할 수 있습니다. 파일 열기 명령이 없는 도우미에서는 저장 경로를 표시합니다. 0.8.3 도우미와 설치 프로그램은 설정 파일이 손상되면 기본 저장 폴더를 사용합니다.

## English

- Refresh site adapters in already-open conversations after an extension update.
- Open setup after async missing-helper failures and keep HWPX errors visible on the PDF tab.
- Use the export tab’s window and release content extraction on cancellation.
- Improve editable HWPX equations for MathML symbols, LaTeX arrays, negated relations, and annotated arrows.
- Display the saved path for older helpers and recover from invalid output settings in the 0.8.3 Windows helper.
