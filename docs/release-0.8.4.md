# 수식Chat to HWPX/PDF 0.8.4 / Formula Chat to HWPX/PDF

## 0.8.4 변경 사항

- Chrome에서 도우미 연결 권한을 허용한 뒤에도 백그라운드 연결 API를 사용할 수 없어 HWPX 저장이 중단되는 문제를 수정했습니다. 필요한 경우에만 임시 확장 탭을 열고 작업이 끝나면 닫습니다.
- 기존 0.8.3 Windows 도우미를 계속 사용할 수 있습니다. 새로 설치할 때는 아래 0.8.4 도우미를 사용하세요.

## 주요 기능

- ChatGPT, Gemini, Claude, NotebookLM 등에서 현재 답변·전체 대화·선택 영역을 PDF 또는 HWPX로 내보냅니다. NotebookLM의 메모·보고서도 지원합니다.
- 지원되는 LaTeX와 MathML을 **한글에서 직접 편집할 수 있는 수식 개체**로 변환합니다. 행렬·연립식·집합 기호를 지원하고, 생략된 식은 문서에 표시합니다.
- 표와 그림·인포그래픽을 보존합니다. 그림은 기본 포함이며, 필요할 때 팝업에서 바로 제외할 수 있습니다.
- 제목·날짜·질문·답변 포함 여부와 PDF 방향을 선택할 수 있습니다. 팝업은 에디토리얼·벤토·옵시디언 테마를 지원합니다.
- PDF는 Chrome 인쇄로 저장합니다. HWPX는 Windows용 한글과 도우미로 PC에서 변환하며, 저장이 끝나면 한글에서 자동으로 엽니다. 대화와 문서는 별도 변환 서버로 보내지 않습니다.

Chrome 웹스토어판은 Chrome이 업데이트합니다. 수동으로 설치할 때는 [Chrome 확장 ZIP](https://github.com/CrowScienceLab/Chat2HwpPdf/releases/download/v0.8.4/Chat2HwpPdf-Chrome-0.8.4.zip)을 풀고 개발자 모드에서 로드하세요. HWPX에 사용하는 [Windows 도우미](https://github.com/CrowScienceLab/Chat2HwpPdf/releases/download/v0.8.4/Chat2HwpPdf-Setup.exe)와 파일별 SHA-256도 이 릴리스에서 받으실 수 있습니다.

## English

### What’s new in 0.8.4

- Fixed HWPX export when Chrome grants the optional helper permission but the running service worker still lacks the native messaging API. If needed, the extension opens a temporary background tab and closes it when the job ends.
- Windows helper 0.8.3 remains compatible. For a fresh installation, use Windows helper 0.8.4 attached below.

### Key features

- Export the current response, full conversation, or selection from ChatGPT, Gemini, Claude, NotebookLM, and other supported AI chats. NotebookLM notes and reports are also supported.
- Convert supported LaTeX and MathML to **editable Hancom equations**. Matrices, cases, and set notation are supported. Unsupported equations are marked in the document.
- Preserve tables, images, and infographics. Images are included by default and can be turned off directly in the popup.
- Choose whether to include titles, dates, questions, and answers, and select PDF orientation. The popup offers Editorial, Bento, and Obsidian themes.
- Save PDFs through Chrome Print. HWPX export uses Hancom Hangul for Windows and the local helper, then opens the saved file in Hangul. Conversations and documents are processed locally without a separate conversion server.

Chrome updates the Web Store edition automatically. For manual installation, extract the [Chrome extension ZIP](https://github.com/CrowScienceLab/Chat2HwpPdf/releases/download/v0.8.4/Chat2HwpPdf-Chrome-0.8.4.zip) and load it in Developer mode. The [Windows helper](https://github.com/CrowScienceLab/Chat2HwpPdf/releases/download/v0.8.4/Chat2HwpPdf-Setup.exe) and SHA-256 checksums are attached to this release.
