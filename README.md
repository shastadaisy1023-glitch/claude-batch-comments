# batch-comments

<img src=".claude-plugin/icon.png" alt="batch-comments icon" width="96">

Claude 데스크톱 앱의 Code 탭에서, 답변의 문장마다 댓글을 달아 두었다가 한 번에 보내는 mod입니다.
A mod for the Code tab of the Claude desktop app: leave a comment on any passage of a reply as you read, then send every comment in one message.

<img src="docs/demo.svg" alt="Select a passage, right-click, Comment on this; write your note above the prompt; your next message carries every comment" width="830">

## 설치 / Install

**Claude 데스크톱 앱 (Desktop app)**

1. Code 탭의 입력창 옆 **+** → **Plugins** → **Add marketplace**
2. `shastadaisy1023-glitch/claude-batch-comments` 입력
3. **Add plugin** → `batch-comments`

**터미널의 Claude Code (Terminal session)**

```
/plugin install batch-comments --marketplace shastadaisy1023-glitch/claude-batch-comments
```

`Add marketplace?`에는 `y`, 범위(scope)는 Enter로 user를 고릅니다. Answer `y` to `Add marketplace?`, then press Enter for the user scope.

**셸에서 (From a shell)**

```bash
claude plugin install batch-comments --marketplace shastadaisy1023-glitch/claude-batch-comments
```

터미널에서 user 범위로 설치하면 데스크톱 앱의 Code 탭에서도 동작합니다. Installed from a terminal at the user scope, it also loads in the desktop app's Code tab.

## 사용법

1. 답변에서 문장을 드래그로 선택하고 우클릭 → **댓글 달기**
   (우클릭 대신 입력창 위의 **선택한 부분에 댓글** 버튼을 눌러도 됩니다)
2. 채팅 입력창 바로 위에 댓글 입력칸이 나타납니다. 댓글을 쓰고 엔터를 치면 저장되고 입력칸은 사라집니다.
3. 읽으면서 1~2를 반복합니다. 같은 자리에 `댓글 N개 대기 중`이 표시됩니다.
4. 다 읽었으면 셋 중 하나로 보냅니다.
   - 평소처럼 메시지를 써서 보내기: 댓글이 메시지 앞에 자동으로 붙습니다.
     댓글 입력칸에 쓰던 글이 저장 전이어도 함께 갑니다.
   - 입력창 위의 **모두 보내기** 누르기
   - **목록**(또는 `/comments`)을 펼쳐 "추가 요청" 칸에서 엔터

모든 것은 채팅 입력창 위 한 곳에 그려지고, 별도 창이나 사이드 패널은 열지 않습니다. 댓글 목록은 **목록**을 누를 때만 펼쳐지며, 거기서 댓글을 하나씩 삭제하거나 모두 비울 수 있습니다.

보낸 말풍선에는 직접 쓴 글 아래에 `[함께 보낸 댓글 N개]`와 각 댓글이 한 줄씩 표시됩니다.

Claude에게는 이렇게 전달됩니다.

```
직전 답변의 각 부분에 단 댓글입니다. 하나씩 모두 반영해 답해 주세요.

1. > 선택한 문장
   댓글: 내가 쓴 댓글
2. > 다른 문장
   댓글: 또 다른 댓글

추가 요청: 함께 보낸 메시지
```

## Usage

1. Select a passage of a reply, right-click, **Comment on this** (or press **Comment on selection** above the prompt).
2. A comment field appears just above the prompt. Type your comment and press Enter: it is kept and the field goes away.
3. Repeat as you read. The same row shows how many comments are waiting.
4. Send them: type your next message as usual (the comments, and one you are still typing, are put in front of it), press **Send all** above the prompt, or unfold **List** (`/comments`) and press Enter in the last field.

Everything is drawn in one place above the prompt: no pane or side panel is opened. The row of a message that carried comments lists them under the words you typed.

## 설정 / Options

| 이름 | 값 | 기본값 |
| --- | --- | --- |
| `language` | `ko`, `en` | `ko` |

## 알아 둘 점 / Limits

- 데스크톱 앱의 Code 탭에서만 우클릭 메뉴가 나옵니다. The right-click row is drawn by the desktop app's Code tab only.
- 댓글은 세션 안에서만 유지됩니다. Comments last for the session.
- 슬래시 명령에는 댓글이 붙지 않고, 다음 메시지를 기다립니다. A slash command carries no comments; they wait for your next message.

## 개발 / Development

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

## 라이선스 / License

[MIT](LICENSE)
