# 휴강 아이폰 앱: 맥에서 빌드해서 TestFlight에 올리기

이 문서는 맥에서 빌드를 맡은 사람이나 에이전트가 처음부터 끝까지 따라 하도록 쓴 것이다.
목표는 하나다. 이 저장소의 아이폰 앱을 빌드해서 App Store Connect의 TestFlight에 올린다.

## 바꾸면 안 되는 것

- 이 저장소(`bcwcksdn11-web/Hugang`)만 다룬다. 같은 계정의 아모그(amog) 저장소, 아모그 Xcode 프로젝트, App Store Connect의 아모그 앱은 열지도 고치지도 않는다.
- 번들 ID, 앱 이름, 게임 파일(`index.html`, `game.js`, `map.json`, `snd/`, `bgm/`)은 고치지 않는다.
- 이 저장소에 커밋하거나 푸시하지 않는다. 빌드하면서 생긴 변경(서명 팀 설정 등)은 로컬에만 둔다.
- 애플 계정 비밀번호나 인증 코드가 필요하면 멈추고 사용자에게 넘긴다. 받아 적거나 저장하지 않는다.

## 앱 정보

| 항목 | 값 |
| --- | --- |
| 저장소 | https://github.com/bcwcksdn11-web/Hugang (공개, `main` 브랜치) |
| 앱 이름 | 휴강 |
| 번들 ID | `com.bangchanwoo.hugang` |
| Xcode 프로젝트 | `ios/App/App.xcodeproj` (스킴 `App`) |
| 구성 | Capacitor 7, Swift Package Manager (CocoaPods 없음) |
| 대상 | 아이폰 전용, iOS 14 이상, 가로 고정(LandscapeRight) |
| 버전 | `MARKETING_VERSION` 0.40 (게임 버전을 따라간다) |
| 빌드 번호 | 올릴 때마다 전보다 커야 한다. 아래 명령은 날짜·시각을 쓴다 |
| 수출 규정 | `ITSAppUsesNonExemptEncryption = NO`가 들어 있어서 따로 답할 것이 없다 |

Xcode 16.4에서 컴파일되고 아이폰 시뮬레이터에서 표지 화면이 뜨는 것까지 확인된 상태다.
실제 기기 실행, 서명, 업로드는 아직 한 번도 해 보지 않았다.

## 먼저 확인할 것

```sh
xcodebuild -version      # Xcode 16 이상
node -v                  # 20 이상
```

- Xcode → Settings → Accounts에 애플 개발자 계정이 로그인되어 있어야 한다. 없으면 사용자에게 로그인을 부탁한다.
- 팀 ID(영문·숫자 10자리)를 알아 둔다. Accounts 화면의 팀 정보나 developer.apple.com → Membership에 있다. 모르면 사용자에게 묻는다.
- App Store Connect에 번들 ID `com.bangchanwoo.hugang`으로 만든 앱이 있어야 업로드가 된다. 없으면 사용자가 appstoreconnect.apple.com → 앱 → 새로운 앱에서 만든다(플랫폼 iOS, 이름 휴강, 기본 언어 한국어, SKU `hugang`). 번들 ID가 목록에 없으면 아래 4번 아카이브를 한 번 돌린 뒤에 다시 보면 생겨 있다.

## 빌드 순서

### 1. 받아서 준비

```sh
git clone https://github.com/bcwcksdn11-web/Hugang.git   # 이미 있으면: git pull
cd Hugang
npm ci
npm run ios:sync
```

`npm run ios:sync`는 게임 파일을 `www/`로 모은 다음 `ios/App/App/public`으로 복사한다.
`public`은 저장소에 들어 있지 않으므로 이 단계를 빼면 빈 화면만 나오는 앱이 만들어진다. 게임이 바뀔 때마다 다시 돌린다.

### 2. 컴파일 확인 (서명 없이)

```sh
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build | tail -5
```

`** BUILD SUCCEEDED **`가 나와야 한다. 안 나오면 여기서 멈추고 오류를 그대로 보고한다.

### 3. 값 정하기

```sh
TEAM=여기에_팀_ID
BUILD=$(date +%y%m%d%H%M)
mkdir -p build
```

### 4. 아카이브

```sh
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath build/Hugang.xcarchive \
  DEVELOPMENT_TEAM="$TEAM" CURRENT_PROJECT_VERSION="$BUILD" \
  -allowProvisioningUpdates archive | tail -5
```

`** ARCHIVE SUCCEEDED **`가 나와야 한다. 자동 서명이라 인증서와 프로비저닝 프로파일은 Xcode가 만든다.

### 5. TestFlight로 올리기

```sh
sed "s/__TEAM__/$TEAM/" ios/ci/ExportOptions.plist > build/ExportOptions.plist
xcodebuild -exportArchive -archivePath build/Hugang.xcarchive \
  -exportOptionsPlist build/ExportOptions.plist -exportPath build/export \
  -allowProvisioningUpdates
```

`ExportOptions.plist`는 App Store Connect 업로드용(`method app-store-connect`, `destination upload`)으로 되어 있다.
명령줄 업로드가 계정 문제로 막히면 Xcode에서 한다: Window → Organizer → 방금 만든 아카이브 → Distribute App → TestFlight & App Store → Upload.

### 6. 올린 뒤

- App Store Connect → 휴강 → TestFlight에 빌드가 뜬다. 처리에 5분에서 30분쯤 걸린다.
- 테스터는 내부 테스터로 넣는다. 내부 테스터는 심사가 없고, 사용자 및 액세스에서 팀 멤버로 먼저 초대해야 한다.
- 외부 테스터는 베타 심사를 받는다. 게임에 이마트, 메가박스, 맥도날드 같은 실제 상호와 실제 학교 이름이 들어 있어서 걸릴 수 있다. 외부로 돌리기 전에 사용자에게 확인한다.

## 끝나고 보고할 것

- 올린 버전과 빌드 번호
- 각 단계의 성공 여부. 실패했으면 오류 문구를 고치지 말고 그대로
- 사용자가 직접 해야 해서 넘긴 일(로그인, 앱 만들기, 테스터 초대 등)

## 기기에서 볼 것 (TestFlight로 설치한 뒤)

- 가로로 켜지고 노치가 왼쪽에 오는지
- 무음 스위치를 켠 상태에서도 효과음이 나는지, 화면을 한 번 누르면 배경음악이 나오는지
- 앱을 완전히 껐다 켜도 이어하기가 되는지
- 49블럭처럼 건물이 많은 곳에서 버벅이는지

## 다음 버전을 올릴 때

```sh
git pull && npm ci && npm run ios:sync
```

그다음 3번부터 다시 한다. 빌드 번호는 명령이 새로 만들어 주고, 버전(`MARKETING_VERSION`)은 저장소에서 게임 버전에 맞춰 올려 둔다.
