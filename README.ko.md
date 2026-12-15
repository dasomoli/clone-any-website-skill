# 보안 강화 버전 설치 및 관리

공개된 HTTPS 사이트를 관찰하고, 별도로 실행한 로컬 미리보기와 비교합니다. 로그인 페이지, 결제, 실제 데이터 입력은 범위에서 제외합니다. Chrome과 Node.js 20 이상, Pillow가 포함된 Python 3가 필요합니다. macOS의 시스템 및 사용자 응용 프로그램 폴더와 Linux의 표준 Chrome 경로를 확인합니다. Python은 아래 전용 가상환경, Codex 번들, 시스템 설치 순서로 찾습니다.

## 새 Mac에 설치

원본과 분리된 공개 포크입니다. 내려받은 파일과 `install.py`를 검토한 후 설치하세요. 설치 경로는 기본적으로 `~/.codex/skills/`입니다. `CODEX_HOME`을 설정했다면 해당 경로의 `skills/`를 사용합니다.

```sh
git clone --branch v0.2.0-hardened.1 https://github.com/dasomoli/clone-any-website-skill.git
cd clone-any-website-skill
python3 -I install.py
```

Codex의 Python에 Pillow가 없다면 Python 3.12로 다음 전용 환경을 만드세요. 전용 환경에 설치한 버전이 우선합니다.

```sh
python3.12 -m venv "$HOME/.local/share/clone-any-website/venv"
"$HOME/.local/share/clone-any-website/venv/bin/python3" -m pip install --only-binary=:all: -r requirements.txt
```

새 대화에서 `$clone-any-website` 이름을 직접 지정하세요. 자동 호출은 비활성화되어 있습니다.

## 업데이트와 복구

검토한 태그나 커밋을 선택해서 갱신합니다. `install.py`는 원격 변경을 자동으로 가져오지 않습니다.

```sh
git fetch origin --tags
git diff HEAD origin/main
# 변경을 검토한 후 원하는 커밋으로 이동합니다.
git switch --detach origin/main
python3 -I install.py --update
```

기존 설치본은 Codex 홈 아래 별도 백업 폴더로 옮기고 경로를 출력합니다. 복구하려면 Codex를 종료하고 새 설치본을 스킬 탐색 경로 밖으로 이동한 다음 백업 폴더의 `clone-any-website`를 원래 위치에 복원하세요. 저장소를 직접 심볼릭 링크로 연결하지 마세요.

## 보안 설정과 한계

- 설정 파일로 셸 명령이나 작업 폴더를 지정할 수 없습니다. 실행 중인 로컬 서버만 사용하며 Chrome과 이미지 비교기에 최소 환경 변수만 전달합니다.
- 검증기는 명령행에서 별도 승인한 HTTPS 원본과 로컬 미리보기만 사용합니다. 공개 IPv4 주소를 확인하고 같은 주소로 연결합니다. GET과 HEAD만 허용하고 외부 리디렉션, WebSocket, 서비스 워커, 32 MiB 초과 응답을 차단합니다. CDN, 로그인, 대형 미디어, 실시간 기능은 검증에 실패할 수 있습니다.
- 결과는 프로젝트의 `.clone-any-website/runs/<실행명>` 아래에 둡니다. 프로젝트의 Git 제외 목록에 `.clone-any-website/`를 추가하고 대상이나 설정이 달라지면 새 실행명을 쓰세요. URL은 origin만 기록하며 입력란을 가립니다. 화면에 표시된 내용은 직접 확인한 후 공유하세요.
- npm 설치 스크립트와 선택적 패키지를 건너뛰고 잠금 파일을 사용합니다. Playwright에 포함된 다른 스킬은 설치 대상에서 제외합니다.

## 검증기 사용

승인한 프로젝트 루트에서 예제 설정을 복사합니다. `target.url`, `allowed_target_origins`, 로컬 포트와 화면 동작을 실제 대상에 맞게 수정합니다. 로컬 서버의 실행 명령은 별도로 검토하세요.

```sh
skill="${CODEX_HOME:-$HOME/.codex}/skills/clone-any-website"
cp -n "$skill/clone-run.example.yaml" clone-run.yaml
# 설정을 수정한 후 승인한 주소를 직접 지정합니다.
node "$skill/scripts/run-verification.mjs" --config clone-run.yaml \
  --allow-origin https://example.com --local-origin http://127.0.0.1:4173
```

허용된 추가 리소스 서버마다 `--allow-origin`을 반복합니다. 비교 대상만 수집하려면 `--target-only`를 사용합니다. 화면 비교 테스트는 외부 사이트 없이 로컬 테스트 페이지에서만 실행합니다.

```sh
npm ci --ignore-scripts --omit=optional --no-bin-links
npm test
python3 -m unittest discover -s tests/python
npm run test:smoke
```

## 원본 변경 반영

[원본 저장소](https://github.com/promptwhisper/clone-any-website-skill)의 기준 커밋은 `upstream-main`에 보존합니다. 원본 업데이트를 반영하려면 해당 브랜치를 검토한 원본 커밋까지 전진시키고, `main`에서 만든 작업 브랜치에 병합해 테스트하세요. 자동으로 동기화되지 않습니다. 이 버전의 변경 이력은 `security-hardening`에서 확인할 수 있습니다. 기존 MIT 라이선스와 저작권 고지를 유지합니다.

GitHub Actions의 기본 검증 작업은 읽기 전용입니다. 관리자가 `main`에서 수동 실행 시 태그 생성 항목을 선택한 경우에만 별도 작업이 테스트를 통과한 커밋에 `v0.2.0-hardened.1` 태그를 만듭니다. 기존 태그는 이동하지 않습니다.
