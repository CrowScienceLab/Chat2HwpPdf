# 수식Chat to HWPX/PDF

Crow Science Lab. · 이제물리 (Now That Physics) · 확장 앱 / Windows 도우미 **0.8.4**

AI 대화의 수식을 한글에서 편집할 수 있는 수식 개체로 보존하여 HWPX로 저장하고, Chrome 인쇄 기능으로 PDF를 저장합니다. 실제 출력 형식은 HWPX와 PDF입니다.

0.8.4는 Chrome이 허용된 도우미 연결 API를 실행 중인 백그라운드에 제공하지 않는 경우에도 HWPX 작업을 시작할 수 있게 합니다. HWPX 자동 열기, 익명·공유 대화 탐지, 팝업을 닫아도 이어지는 변환, 에디토리얼·벤토·옵시디언 테마도 사용할 수 있습니다. [0.8.4 변경 기록](docs/release-0.8.4.md)

0.7.0은 본문 11pt·줄간격 150%, 전체 제목 20pt, 중간제목 15pt와 앞 빈 줄을 적용합니다. 그림·인포그래픽은 기본 포함입니다. 출력 설정에서 “그림 제외”를 선택하면 텍스트·수식만 출력합니다. 외부 그림이나 대화형 시각화는 필요한 경우 화면의 정적 이미지로 보존합니다. 내보내는 동안 해당 탭을 유지하세요. 설치 완료 후 버튼은 닫기로 바뀝니다.

## 처음 사용하기

1. Chrome 웹스토어에서 확장 앱을 설치합니다.
2. **PDF는 바로 사용**합니다. 별도 도우미나 한글 설치가 필요하지 않습니다.
3. **HWPX**를 사용하려면 확장의 **설치 · 저장 폴더 → 한글 변환 도우미 받기**를 누릅니다.
4. 다운로드한 `Chat2HwpPdf-Setup.exe`를 실행하고 **설치**를 누릅니다.
5. 설치 안내 화면으로 돌아오면 연결을 확인합니다. 연결 권한을 허용하지 않았다면 **도우미 연결 확인**을 누릅니다.

HWPX에는 Windows 데스크톱 한글이 필요합니다. 웹스토어 확장 ID와 저장 위치는 기본값으로 설정됩니다. 저장 위치는 확장에서 변경할 수 있습니다. 개발용으로 압축해제하여 로드한 확장은 [고급 설치 안내](docs/advanced-install.md)를 참고하세요.

같은 Windows 계정의 Chrome 프로필은 도우미를 공유합니다. 프로필별로 확장을 설치하고 도우미 연결 권한을 허용하세요. 웹스토어 확장은 Chrome이 자동으로 업데이트합니다. 호환되는 도우미는 계속 쓸 수 있으며, 파일·폴더 열기 기능은 0.8.0 도우미에서 지원합니다.

## 프로젝트 구조

- `chrome-extension/`: Chrome 확장 개발 및 압축해제 로드 영역. `manifest.json`이 이 폴더에 있습니다.
- `windows-helper/`: Windows 연결 도우미·한글 COM·설치 프로그램·보안 모듈.
- `branding/`: Windows ICO, 설명용 512px 이미지, 웹스토어 440×280 홍보 이미지.
- `release.json`: 공통 버전·웹스토어 ID·배포 저장소 설정.
- `scripts/`: 버전 동기화·아이콘 생성·배포 패키징.
- `tests/`: 수식·사이트·PDF·연결·설치 검증.
- `docs/`: 사용자 안내, 개인정보처리방침, 버전별 변경 기록.
- `dist/<version>/`: 생성한 확장 ZIP·설치 EXE·소스 ZIP·이미지·체크섬.
- `tmp/`: 임시 검증 결과. 작업 종료 후 작업 공간의 `_archive`로 이동합니다.

## 빌드와 검증

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run build
npm.cmd test
$env:AICE_BROWSER_CHANNELS = 'chrome,msedge'
npm.cmd run test:print
node tests/native-host-ping.mjs
```

`npm run build`는 버전 동기화와 기본 회귀 검증을 거쳐 로컬 배포 패키지를 생성합니다. Windows의 .NET Framework x86 컴파일러와 Node.js가 필요합니다. 기본 회귀 테스트는 ChatGPT, Gemini, Claude, Grok, Perplexity, DeepSeek, Copilot, Meta AI, Qwen, Kimi 및 NotebookLM의 대화 구조를 검증합니다.

실서비스 검사에는 접근 가능한 테스트 대화나 공개 공유 페이지를 사용합니다. 저장소 밖 JSON 파일에 항목별로 `url`, 앱에 표시되는 사이트 이름 `site`, 기대 답변 수 `answers`를 지정합니다. 로그인이 필요한 테스트는 해당 테스트 계정의 Playwright `storageState` 파일 경로를 항목에 추가할 수 있습니다. `AICE_LIVE_FIXTURES`에 JSON 파일 경로를 지정하면 빌드에서 함께 검사합니다. 따로 실행하는 명령은 `npm run test:llm:live`입니다.

## 데이터와 제거

대화 내용은 PC 내부에서 처리하고 외부 변환 서버로 전송하지 않습니다. Windows ‘설치된 앱 → 수식Chat 도우미 → 제거’로 도우미를 제거하고, Chrome에서 확장을 삭제합니다. 저장한 문서는 보존합니다.

설치 파일은 아직 코드 서명되지 않았습니다. [저작권 표시](chrome-extension/COPYRIGHT.txt) · [개인정보처리방침](docs/privacy.md) · [타사 고지](THIRD_PARTY_NOTICES.md)

## English

PDF works immediately through Chrome. HWPX requires Hancom Hangul and the Windows helper. Chrome profiles under the same Windows user can share one helper installation, and each profile grants its own connection permission. Chrome updates the Web Store extension automatically. Compatible helpers can continue to convert documents after an extension update.
