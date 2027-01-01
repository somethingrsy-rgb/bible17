# 성경 읽기 (개역한글, 모임용)

개역한글 성경을 휴대폰에서 읽는 페이지입니다. 이름과 각자 정한 비밀번호로 로그인하면 완료 도장과 올린 녹음을 모임 사람들이 함께 봅니다. 절 체크와 올리지 않은 녹음은 각자 휴대폰에만 저장됩니다.

성경전서 개역한글판 (대한성서공회)

## 서버 (파이어베이스 프로젝트 `bible17`)

- `firebase/entry.js`: 연결 코드. 고친 뒤 `firebase` 폴더에서 `npm install`, `npm run build` 를 실행하면 `firebase.js` 가 다시 만들어집니다.
- `firebase/firestore.rules`, `firebase/storage.rules`: 보안 규칙. 고치면 파이어베이스 콘솔의 규칙 탭에도 붙여 넣고 게시해야 합니다.
- 모임 비밀번호: Firestore 의 `config/join` 문서, `code` 칸 (문자열). 콘솔에서만 바꿉니다. 바꿔도 이미 가입한 사람은 그대로 들어옵니다.
- 비밀번호를 잊은 사람: Firestore 의 `members` 에서 `n` 이 그 이름인 문서의 ID 를 찾고, Authentication 에서 그 ID 로 시작하는 사용자를 삭제합니다. 같은 이름으로 다시 가입하면 기록이 그대로 이어집니다.
- 모임에서 내보내기: `joins` 에서 그 사람의 문서를 지우고, Authentication 사용자도 삭제합니다.
