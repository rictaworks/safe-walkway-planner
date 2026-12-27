# 設計書：safe-walkway-planner（工事現場前の歩行者通路の計画と日常点検）

## 1. 概要

| 項目 | 内容 |
|---|---|
| リポジトリ名 | `safe-walkway-planner` |
| 対象エディション | デモ版（アイデアの視覚化） |
| プラットフォーム | ウェブ（計画者・確認者は PC のブラウザ、現場の点検者と歩行者はスマートフォンのブラウザ） |
| 公開形態 | OSS（MITライセンス） |
| 対象現場の例 | 歩道に面した古い建物の外壁改修工事で、仮囲い・資材・足場が歩道を占める現場 |
| 参照した基準 | 建設工事公衆災害防止対策要綱（建築工事等編）第15・第23・第33（参照日 2026-12-26） |
| 参照日 | 2026-12-26 |

### 1.1 プラットフォームの選定理由

成果物を直接使うのは、工事の施工者（歩行者通路を計画する人）、計画を確認する人、毎日歩道側を点検する現場の人、そして現場の前を歩く歩行者であり、ターゲットは人間である。通路の幅・防護の要否・案内の内容は、歩道の幅や占用物の位置、建物の高さといった入力によって変わるため、電子書籍・動画は選べない。計画者は図面と数値を扱うためPC、点検者と歩行者は現場で片手で使うためスマートフォンとなり、両方から同じものを開けるウェブとする。センサーで仮囲いの位置を測るなどのハードウェア連携は、課題の核心（着工前の計画に歩行者の動線と落下物防護を組み込む仕組みがない）を解かないため付与しない。

### 1.2 公開形態の選定理由

本サービスの提供価値は、工事の計画に歩行者の安全を必須項目として組み込むことであり、セキュリティそのものではない。よってOSSとする。現場ごとの計画データはリポジトリに含めず、導入先のデータベースに置く。

### 1.3 基準値の扱い

通路の幅・有効高さ・防護棚の段数などの判定に使う数値は、Domain Core に直接書かず、「基準値セット」として外から渡す。初期値は1.3節の表の参照基準に合わせる。参照基準に数値がないもの（車両に残す最小幅など）は導入先が設定し、未設定のまま判定しない。

| 基準値 | 初期値 | 出典 |
|---|---|---|
| 通路の最小幅（高齢者・車椅子使用者等の通行が想定されない場合） | 0.75 m | 参照基準 第33 |
| 通路の最小幅（原則） | 0.90 m | 参照基準 第33 |
| 通路の最小幅（歩行者の多い箇所） | 1.50 m | 参照基準 第33 |
| 通路の最小有効高さ | 2.1 m | 参照基準 第33 |
| 落下物の防護範囲（水平距離） | 5 m | 参照基準 第23 |
| 落下物の防護範囲（ふ角） | 75 度 | 参照基準 第23 |
| 防護棚を1段以上とする工事部分の高さ | 10 m | 参照基準 第23 |
| 防護棚を2段以上とする工事部分の高さ | 20 m | 参照基準 第23 |
| 最下段の防護棚と工事部分との高さの差の上限 | 10 m | 参照基準 第23 |
| 車両の通行に残す最小幅 | なし（導入先が設定） | ― |
| 反対側への迂回で横断箇所までの最大距離 | なし（導入先が設定） | ― |
| 案内標識を分岐点の手前に置く距離 | なし（導入先が設定） | ― |
| 点検で測った幅と計画の幅の許容差 | なし（導入先が設定） | ― |
| 毎日の点検の締め切り時刻 | なし（導入先が設定） | ― |

## 2. 解決する課題

外壁改修工事で、歩道の大半が仮囲いと足元のブロック・資材に占められ、歩行者は狭い残り幅か車道の路肩へ押し出されている。外壁は劣化して足場と養生ネットに覆われているが、歩道の上に屋根や防護棚はない。仮囲いの上端は歩道側へ曲がって突き出し、歩道には外壁の破片が散らばっている。標識とバリケードは車両の誘導を主目的に置かれ、歩行者に「車道側へ回避」を促している。

根本原因は、工事の占用と交通処理の計画に、歩行者の代替動線と落下物防護を必須項目として組み込む仕組みがないことである。本サービスは、次の3つの対策をソフトウェアで実現する。

1. 着工前に、歩道の寸法・占用物・建物の高さから、歩行者通路の案を自動で評価し、基準を満たす歩行者動線図と必要な措置の一覧を作って、確認者の承認を得るまで着工できない状態にする
2. 歩行者通路を、歩道内に残すか、車道側に柵で区切った仮設歩行帯を設けるか、反対側の歩道へ迂回させるかを、幅・頭上防護・車道との区分・段差・横断箇所の条件で判定し、屋根や防護棚が要る範囲を示す
3. 承認された計画から毎日の点検項目を作り、歩道側の点検と清掃を毎日の作業にする。重大な不備があれば、現場の掲示ページに通路が使えないことと迂回先を直ちに表示する

## 3. 用語

| 用語 | 定義 |
|---|---|
| 現場（Site） | 1件の工事。工事期間と、面する歩道区間を持つ |
| 歩道区間（Segment） | 建物の前の、まっすぐな歩道の一区間。長さ方向の位置 s（m）と、建物側からの距離 y（m）で位置を表す。建物側の線が y = 0、縁石が y = 歩道幅 |
| 占用物（Occupancy） | 歩道上に置く仮囲い・ブロック・資材・足場の脚、または街路樹・電柱などの既存の障害物。長さ方向 [s1, s2]、幅方向 [y1, y2] の長方形で表す |
| 通路（Walkway） | 歩行者が通る帯。幅・有効高さを持つ |
| 通路案（Route option） | 歩行者通路の取り方。A：歩道内に残す、B：車道側に柵で区切った仮設歩行帯を設ける、D：反対側の歩道へ迂回させる、の3種類 |
| 防護範囲 | 落下物から歩行者を守る措置が要る、建物からの水平距離の範囲 |
| 頭上防護 | 防護棚（朝顔）、屋根付き通路の屋根、ネット・シート類による覆い |
| 措置（Measure） | 通路案を成り立たせるために必要な対応。例：車道側の柵を隙間なく置く、頭上防護を設ける、段差にスロープを置く、通路の脇の駐車を禁じる、歩行者向けの案内標識を置く |
| 計画（Plan） | 1つの現場について、選んだ通路案と措置をまとめたもの。版番号を持ち、承認されると固定される |
| 基準値セット | 判定に使う数値の組（1.3節） |
| 日常点検（Daily inspection） | 承認された計画から作った点検項目を、毎日歩道側で確かめた記録 |
| 掲示ページ | 現場の両端に貼る案内札の二次元コードから、歩行者が開くページ |

## 4. 利用者と利用場面

| 利用者 | 場面 |
|---|---|
| 計画者（施工者） | 着工前に、歩道の寸法・占用物・建物の高さ・歩行者の状況を入力し、通路案の評価を見て計画を作り、確認に出す |
| 計画者 | 確認者から差し戻された計画を直して出し直す。工事の途中で占用物を増やすときに新しい版を作る |
| 確認者 | 出された計画を、評価結果と動線図で確かめ、承認または差し戻す |
| 現場の点検者 | 毎日、作業を始める前に歩道側を点検し、結果を記録する |
| 歩行者 | 現場の前で案内札の二次元コードを読み取り、通路の場所・迂回先・その日の点検の状況を見る |

## 5. 機能要件

### 5.1 計画者向け

| ID | 機能 | 内容 |
|---|---|---|
| P-01 | 現場の登録 | 現場名（架空の名前）、工事期間、夜間も通路を開けるか、を登録する |
| P-02 | 歩道区間の入力 | 歩道区間の長さ・歩道幅・縁石の段差の有無・車道幅・車道の路肩の駐車の有無と幅・区間の両端の外の歩道の有効幅を入力する |
| P-03 | 占用物の入力 | 占用物の種類と位置（s1, s2, y1, y2）を、平面図の上で描くか数値で入力する。仮囲い・ブロック・資材・足場の脚・既存の障害物を区別する |
| P-04 | 建物と頭上の入力 | 工事部分の最高の高さ、外壁の劣化の有無、足場の下の有効高さ、防護棚の段ごとの高さと張り出し、屋根付き通路の有無と屋根の下の高さを入力する |
| P-05 | 歩行者の状況の入力 | 歩行者が多い箇所か、高齢者・車椅子使用者・ベビーカーの通行を想定するか（既定は想定する）を入力する。想定しない場合は理由を必須とする |
| P-06 | 迂回の条件の入力 | 反対側の歩道の有効幅と段差の解消の有無、区間の両端から最寄りの横断箇所までの距離と横断箇所の種類を入力する |
| P-07 | 通路案の評価 | 通路案A・B・Dを評価し、それぞれの合否、満たさない条件、必要な措置を表示する。合格した案の中で推奨の案を示す |
| P-08 | 動線図の表示 | 歩道区間の平面図に、占用物・通路・柵・頭上防護の範囲・防護範囲・案内標識・迂回の経路を重ねて表示する |
| P-09 | 標識の配置 | 案内標識を、位置・向き（歩行者向け／車両向け）・内容の種類で登録し、配置の不備を表示する |
| P-10 | 確認に出す | 選んだ通路案が合格し、措置がすべて計画に入っている場合だけ、確認に出せる |
| P-11 | 版の作成 | 承認後に条件を変えるときは、承認済みの版を複製した新しい版を作る。承認済みの版は変更できない |

### 5.2 確認者向け

| ID | 機能 | 内容 |
|---|---|---|
| R-01 | 計画の確認 | 出された計画の評価結果・動線図・措置の一覧・計画者が選んだ理由を表示する |
| R-02 | 承認 | 計画を承認する。承認すると、その版が現場の有効な計画になり、着工できる状態になる |
| R-03 | 差し戻し | 理由を必須として差し戻す |

### 5.3 現場の点検者向け

| ID | 機能 | 内容 |
|---|---|---|
| F-01 | 着工の記録 | 有効な計画がある場合だけ、着工を記録できる |
| F-02 | 日常点検 | その日の点検項目を表示し、項目ごとに「良」「不良」と、通路の最狭幅の実測値を記録する |
| F-03 | 点検結果の判定 | 記録した点検を「通行可」「当日中に是正」「通行停止」に判定し、必要な対応を表示する |
| F-04 | 是正の記録 | 不良の項目を直したことを記録し、判定を更新する |
| F-05 | 点検の履歴 | 日ごとの点検の判定と、未点検の日を一覧にする |
| F-06 | 完了の記録 | 工事の完了を記録する。完了後は掲示ページに「工事は終わりました」と表示する |

### 5.4 歩行者向け

| ID | 機能 | 内容 |
|---|---|---|
| W-01 | 通路の案内 | 掲示ページの最上部に、通路の場所（「この歩道をそのまま進む」「車道側の柵の内側を進む」「反対側の歩道へ渡る」）を大きく表示する |
| W-02 | 迂回の案内 | 迂回の場合、どこで渡り、どこで戻るかを、読み取った案内札の位置を基準に表示する |
| W-03 | その日の状況 | その日の点検の判定（通行可・当日中に是正・通行停止・本日の点検は未実施）を表示する。通行停止のときは、使える迂回先、なければ「係員の誘導に従ってください」だけを表示する |
| W-04 | 工事の情報 | 工事期間と、工事が歩行者の通行に関わることを表示する。連絡先などの個人の情報は表示しない |

## 6. ロジック（自然言語による関数定義）

Domain Core は次の関数で構成する。すべて入力から出力が一意に決まる純粋な関数とし、画面・通信・データベース・現在時刻に依存しない（現在時刻が要る関数は引数で受け取る）。長さはメートル、角度は度で扱い、数値の比較は 0.001 m の誤差を許して行う。

### 6.1 validateSegmentInput(歩道区間, 占用物の一覧, 建物と頭上, 基準値セット) → 不備の一覧

1. 歩道区間の長さが 0 より大きく 500 以下でなければ「SEGMENT_LENGTH_INVALID」とする。
2. 歩道幅・車道幅・区間の両端の外の歩道の有効幅が 0.5 以上 30 以下でなければ「WIDTH_INVALID」とする。
3. 占用物ごとに、s1 < s2、y1 < y2 でなければ「OCCUPANCY_SHAPE_INVALID」とする。
4. 占用物の s が 0 未満または区間の長さを超える、または y が 0 未満または歩道幅を超えるものは「OCCUPANCY_OUT_OF_SEGMENT」とする（はみ出しを切り詰めて受け入れない。占用の実態と計画がずれるため）。ただし種類が「車道側の柵」の占用物は、y が歩道幅を超えてよい。
5. 工事部分の最高の高さが 0 以上 200 以下でなければ「HEIGHT_INVALID」とする。
6. 防護棚の段の高さが工事部分の最高の高さを超えるものは「SHELF_ABOVE_WORK」とする。
7. 歩行者の通行で「高齢者・車椅子使用者等を想定しない」とした場合に理由が空なら「ACCESSIBILITY_REASON_REQUIRED」とする。
8. 判定に使う基準値のうち未設定のものを「SETTING_MISSING（基準値の名前）」とする。迂回の条件が入力されていない場合、迂回に関する基準値の未設定は不備としない。
9. 不備の一覧を返す。不備が1件でもあれば、以降の評価は行わない。

### 6.2 requiredClearance(歩行者の状況, 基準値セット) → 必要な幅と有効高さ

1. 必要な幅の候補に、通行が想定されない場合の最小幅を入れる。
2. 高齢者・車椅子使用者等の通行を想定する（既定）なら、原則の最小幅を候補に加える。
3. 歩行者の多い箇所なら、歩行者の多い箇所の最小幅を候補に加える。
4. 必要な幅は候補の最大値とする（例：想定する＋多い箇所なら 1.50 m）。
5. 必要な有効高さは最小有効高さとする。
6. 必要な幅と有効高さを返す。

### 6.3 computeSidewalkGaps(歩道区間, 占用物の一覧) → 区間ごとの空き帯

1. すべての占用物の s1 と s2、および 0 と区間の長さを区切り位置として集め、小さい順に重複を除いて並べる。
2. 隣り合う区切り位置の間を「小区間」とする。小区間ごとに、その小区間と長さ方向で重なる占用物の y の範囲を集める。
3. 0 から歩道幅までのうち、集めた y の範囲で覆われていない部分を、連続する「空き帯」[ya, yb] として求める。空き帯の幅は yb − ya とする。
4. 小区間ごとの空き帯の一覧を、s の小さい順に返す。空き帯が1つもない小区間も、空の一覧として残す。

### 6.4 widestSidewalkPath(区間ごとの空き帯) → 歩道内の最良の通り道 または 通れない

歩行者が占用物をよけて横にずれながら進む場合を扱うため、空き帯を節点とするグラフで「いちばん狭いところが最も広い通り道」を求める。

1. 各空き帯を節点とする。節点の幅はその空き帯の幅とする。
2. 隣り合う小区間の空き帯どうしで、y の範囲が重なるものを辺で結ぶ。辺の幅は重なりの長さとする（ずれて進めるのは重なった幅の分だけだから）。
3. 最初の小区間の空き帯から、最後の小区間の空き帯までの経路のうち、経路上の節点の幅と辺の幅の最小値（ボトルネック幅）が最大になるものを求める。
4. ボトルネック幅が等しい経路が複数あるときは、y の位置の変化の合計が小さい方を選ぶ。それも等しければ、建物から遠い（y が大きい）空き帯を通る方を選ぶ（落下物の防護範囲から離れるため）。
5. どの小区間かで空き帯が1つもない、または最初から最後までつながらない場合は「通れない」を返す。
6. 経路（小区間ごとの空き帯の列）とボトルネック幅、ボトルネックになった位置 s を返す。

### 6.5 protectionReach(工事部分の最高の高さ, 基準値セット) → 防護範囲の水平距離

1. ふ角による範囲 = 工事部分の最高の高さ ÷ tan（ふ角）とする（ふ角 75 度、高さ 20 m なら約 5.36 m）。
2. 防護範囲の水平距離 = max（水平距離の基準値, ふ角による範囲）とする。
3. 返す。

### 6.6 requiredOverheadProtection(建物と頭上, 基準値セット) → 必要な頭上防護

1. 工事部分の最高の高さが、2段の基準の高さ以上なら「防護棚2段以上」、1段の基準の高さ以上なら「防護棚1段以上」、それ未満なら「防護棚は不要」を、棚の段数の要件とする。
2. 棚の段数の要件が「不要」でも、外壁の劣化がある、または足場上で作業がある場合は「ネット・シート類による覆い」を要件とする。
3. 防護棚を要する場合、最下段の棚の高さが（工事部分の最高の高さ − 高さの差の上限）未満なら「LOWEST_SHELF_TOO_LOW」とする。
4. 防護棚・屋根・足場の下を通路が通る場合、それぞれの下の高さが必要な有効高さ未満なら「HEADROOM_INSUFFICIENT」とする。
5. 要件と不備を返す。

### 6.7 isUnderProtection(通路の y の範囲, 区間の範囲, 頭上の設備, 防護範囲) → 守られている・守られていない部分

1. 通路の y の範囲のうち、防護範囲の水平距離より建物側にある部分を「防護が要る部分」とする。防護範囲の外だけを通る通路は、頭上防護なしで「守られている」とする。
2. 防護が要る部分が、長さ方向のすべてで、次のどれかの下にあれば「守られている」とする。
   - 必要な段数を満たす防護棚の張り出しの内側（棚の張り出しの先端の y が、防護が要る部分の外側の端以上）
   - 屋根付き通路の屋根（屋根の下の高さが必要な有効高さ以上）
3. ネット・シート類の覆いだけで足りる要件（6.6 の手順2）の場合は、外壁の工事範囲が覆われていれば「守られている」とする。
4. 守られていない部分を、長さ方向の位置の範囲の一覧で返す。

### 6.8 evaluateRouteA(歩道内の最良の通り道, 必要な幅と有効高さ, 頭上の判定, 占用物の一覧) → 通路案Aの評価

1. 通り道が「通れない」なら、不合格「A_BLOCKED」とする。
2. ボトルネック幅が必要な幅未満なら、不合格「A_TOO_NARROW（不足する幅と位置）」とする。
3. 通り道の中から、必要な幅の帯を、建物からできるだけ遠い位置に取る（各空き帯の中で縁石側に寄せる。ずれは隣の空き帯との重なりの中で行う）。これを通路の帯とする。
4. 通路の帯について 6.7 を求め、守られていない部分があれば、措置「頭上防護を追加（範囲）」を加える。屋根付き通路または防護棚の延長で解消できない場合（足場の下の高さが必要な有効高さ未満など）は不合格「A_HEADROOM」とする。
5. 通路の帯と作業場（仮囲い・資材）との境に、措置「さく・パネルで区切る」を加える。
6. 必要な措置がすべて計画に入っていれば合格、入っていない措置があれば「措置待ち」とする。
7. 評価（合否、通路の帯、ボトルネック幅、措置の一覧、不足の内容）を返す。

### 6.9 evaluateRouteB(歩道区間, 仮設歩行帯の幅, 必要な幅と有効高さ, 頭上の判定, 基準値セット, 歩行者の状況) → 通路案Bの評価

1. 仮設歩行帯の幅が必要な幅未満なら、不合格「B_TOO_NARROW」とする。
2. 車両に残る幅 = 車道幅 − 仮設歩行帯の幅 − （路肩に駐車があり、その駐車を禁じない場合は駐車の幅）とする。車両に残る幅が車両に残す最小幅未満なら、不合格「B_VEHICLE_LANE_TOO_NARROW」とする。
3. 措置「車道との境に、移動さくを隙間なく置く（さくの間はロープ等で塞ぐ）」を必ず加える。
4. 路肩に駐車がある場合、措置「仮設歩行帯の範囲の駐車を禁じる」を加える。
5. 縁石に段差があり、高齢者・車椅子使用者等の通行を想定する場合、措置「仮設歩行帯の両端の段差にスロープを置く」を加える。
6. 仮設歩行帯の y の範囲（歩道幅から歩道幅＋帯の幅）について 6.7 を求め、守られていない部分があれば措置「頭上防護を追加（範囲）」を加える。
7. 措置「仮設歩行帯を区間の両端より外まで延ばし、占用物のない歩道と縁石の切れ目またはスロープでつなぐ」を加える。区間の外で歩道へ戻れない（両端の外の歩道の有効幅が必要な幅未満と入力された）場合は、不合格「B_NO_ENTRY」とする。
8. 必要な措置がすべて計画に入っていれば合格、入っていなければ「措置待ち」とする。評価を返す。

### 6.10 evaluateRouteD(迂回の条件, 区間の長さ, 車道幅, 必要な幅, 基準値セット, 歩行者の状況) → 通路案Dの評価

1. 迂回の条件が入力されていなければ、「評価しない」を返す。
2. 区間の両端から横断箇所までの距離のどちらかが、最大距離を超えるなら、不合格「D_CROSSING_TOO_FAR」とする。
3. 横断箇所の種類が「信号のある横断歩道」「横断歩道」のどちらでもないなら、不合格「D_NO_SAFE_CROSSING」とする（車道を横切らせる迂回は案内しない）。
4. 反対側の歩道の有効幅が必要な幅未満なら、不合格「D_OPPOSITE_TOO_NARROW」とする。
5. 高齢者・車椅子使用者等の通行を想定し、横断箇所の段差が解消されていない場合は、不合格「D_NOT_STEP_FREE」とする。
6. 追加の歩行距離 = 開始側の横断箇所までの距離 ＋ 終了側の横断箇所までの距離 ＋ 車道幅 × 2 とする。
7. 措置「区間の両端の手前に、歩行者向けの迂回の案内標識を置く」を加える。
8. 評価（合否、追加の歩行距離、措置の一覧）を返す。

### 6.11 recommendRoute(各案の評価) → 推奨の案と並び

1. 合格または措置待ちの案だけを候補とする。
2. 候補を A、B、D の順に並べる。歩行者を自分の側の歩道に残す案ほど、横断の危険と遠回りがないためである。
3. 先頭を推奨の案とする。候補がない場合は「推奨なし（工事の占用を減らすか、迂回の条件を見直す）」を返す。
4. 不合格の案は、不合格の理由とあわせて並びの後ろに置く。

### 6.12 checkSigns(標識の一覧, 選んだ通路案, 歩道区間, 基準値セット) → 標識の不備の一覧

通路案を選ぶ前の評価の画面では、推奨の案を「選んだ通路案」として判定する。

1. 区間の両端（s = 0 の手前と s = 区間の長さの先）のそれぞれで、歩行者向けの「歩行者通路の案内」の標識が、通路が分かれる位置から案内標識の距離以上手前にない場合は「PEDESTRIAN_SIGN_MISSING（端）」とする。
2. 歩行者から見える向きに、内容が「車道側へ回避」の標識があれば「SIGN_DIRECTS_TO_CARRIAGEWAY」とする。この標識は車両の誘導のためのものであり、歩行者には車道へ出よとしか読めないためである。案Bでも、歩行者には「歩行者通路の案内」の標識で、柵の内側の歩行帯を示す。
3. 通路の帯の上（通路の y の範囲で、必要な有効高さより下）に置かれた標識は「SIGN_IN_WALKWAY」とする。
4. 不備の一覧を返す。

### 6.13 assemblePlan(現場, 入力, 選んだ通路案, 選んだ理由, 計画に入れた措置, 標識, 基準値セット) → 計画 または 不備

1. 6.1 を実行し、不備があれば返す。
2. 6.2〜6.10 で各案を評価し、6.11 で並べる。
3. 選んだ通路案が不合格なら「SELECTED_ROUTE_FAILS」を返す。措置待ちの場合は、足りない措置を「MEASURE_MISSING（措置）」として返す。
4. 選んだ通路案が推奨の案でない場合、選んだ理由が空なら「REASON_REQUIRED」を返す。
5. 6.12 の標識の不備が1件でもあれば返す。
6. 6.6 の不備（LOWEST_SHELF_TOO_LOW、HEADROOM_INSUFFICIENT）があれば返す。
7. 計画（評価の結果、選んだ案、措置、標識、点検項目の元になる条件、使った基準値セットの写し）を返す。基準値セットを写して持たせるのは、後で基準値を変えても承認済みの計画の判定が変わらないようにするためである。

### 6.14 transitionPlan(計画の状態, 操作, 操作の条件) → 新しい状態 または エラー

1. 下書き → 確認待ち：操作「確認に出す」。6.13 が不備なく通った場合だけ許す。
2. 確認待ち → 承認済み：操作「承認」。
3. 確認待ち → 差し戻し：操作「差し戻し」。理由が空なら「REASON_REQUIRED」。
4. 差し戻し → 下書き：操作「直す」。版番号は変えない。
5. 承認済み → 置き換え済み：同じ現場の新しい版が承認されたとき、それまでの承認済みの版に対して行う。
6. 承認済みの計画への変更の操作は「PLAN_LOCKED」とする。変更は新しい版（下書き）を作って行う。
7. それ以外の操作は「INVALID_TRANSITION」とする。

### 6.15 transitionSite(現場の状態, 操作, 有効な計画の有無) → 新しい状態 または エラー

1. 計画中 → 着工可：有効な計画（承認済みの版）ができたとき。
2. 着工可 → 工事中：操作「着工」。
3. 計画中で「着工」を行おうとしたら「NO_APPROVED_PLAN」とする。
4. 工事中 → 完了：操作「完了」。
5. 完了からの操作は「SITE_COMPLETED」とする。

### 6.16 buildChecklist(計画) → 点検項目の一覧

承認された計画の内容から、毎日の点検項目を作る。項目には「重大」か「要是正」かの区分を付ける。

| 項目 | 作る条件 | 区分 |
|---|---|---|
| 通路の最狭幅を実測する（数値） | 常に（案Dでは反対側の歩道の入口で測る） | 重大 |
| 車道側の移動さくに隙間がない | 案B | 重大 |
| 作業場との境のさく・パネルが計画どおりある | 案A・B | 重大 |
| 区間の両端で、歩道の通行止めのさくが閉じている | 案D | 重大 |
| 頭上防護（防護棚・屋根・ネット）が計画どおりある | 頭上防護の措置がある | 重大 |
| 仮囲いの上端・端部が、必要な有効高さより下で通路側へ張り出していない | 仮囲いがある | 重大 |
| 通路に瓦礫・資材・水たまりがない | 常に | 要是正 |
| 歩行者向けの案内標識が計画どおりの位置と向きにある | 常に | 要是正 |
| 段差のスロープが計画どおりある | スロープの措置がある | 要是正 |
| 仮設歩行帯の範囲に駐車がない | 駐車を禁じる措置がある | 重大 |
| 夜間の照明が点く | 夜間も通路を開ける | 要是正 |

### 6.17 judgeInspection(点検の記録, 計画, 是正の記録) → 判定と対応

1. 実測した最狭幅が、計画の必要な幅未満なら、その項目を「不良（重大）」とする。必要な幅以上でも、計画のボトルネック幅より許容差を超えて狭ければ「計画との差あり」を注記する（判定は変えない）。
2. 是正の記録がある項目は「良」として扱う。
3. 重大の項目に不良が1件でもあれば「通行停止」とする。対応は「通路を閉じ、迂回案（案D）が合格していれば迂回の案内に切り替える。合格していなければ係員が誘導する」とする。
4. 重大の項目がすべて良で、要是正の項目に不良があれば「当日中に是正」とする。
5. すべて良なら「通行可」とする。
6. 判定と、不良の項目と、対応を返す。

### 6.18 dailyStatus(日付, その日の点検の判定, 現在時刻, 基準値セット, 現場の状態) → 掲示の状況

1. 日付と時刻は日本時間で扱う。日付の境目と締め切り時刻の比較はコードで行う。
2. 現場が完了なら「工事は終わりました」を返す。工事中でなければ「工事は始まっていません」を返す。
3. その日の点検がなければ、締め切り時刻より前は「本日の点検はこれから」、後は「本日の点検は未実施」を返す。
4. 点検があれば、その判定（通行可・当日中に是正・通行停止）を返す。同じ日に複数の点検（是正後の再判定を含む）があれば、最後に記録したものを使う。
5. 返す。

### 6.19 pedestrianGuidance(計画, 掲示の状況, 案内札の位置) → 歩行者向けの案内の部品

1. 案内札は区間の両端に置き、「開始側」「終了側」のどちらかを持つ。
2. 掲示の状況が「通行停止」の場合、計画の案Dが合格していれば迂回の部品を、していなければ「係員の誘導に従う」の部品だけを返す。
3. 通行停止でない場合、選んだ通路案に応じて次を返す。
   - 案A：「この歩道をそのまま進む」「通路は建物側から離れた側」
   - 案B：「縁石の切れ目から、車道側の柵の内側の歩行帯へ進む」「区間の先で歩道に戻る」
   - 案D：「この先の横断歩道で反対側へ渡る」「区間の先の横断歩道でこちら側へ戻る」。読み取った札が終了側なら順序を入れ替える
4. 掲示の状況と、工事期間の部品を加える。
5. 部品は文字列ではなく「種類・値」の組で返す。文言は画面側の設定ファイルで組み立てる。

### 6.20 summarizeInspections(現場, 点検の一覧, 期間) → 日ごとの一覧

1. 期間内の工事中の日ごとに、その日の最後の判定を取り出す。
2. 点検がない日を「未点検」とする。
3. 日付の新しい順に並べ、「通行停止」「未点検」「当日中に是正」の日数を数えて返す。

## 7. 非機能要件

| 区分 | 要件 |
|---|---|
| 読みやすさ | 文字と背景のコントラスト比は4.5:1以上。掲示ページの通路の場所と、その日の状況は、画面幅の3分の1以上の高さで表示する |
| 片手操作 | 点検画面は、項目ごとに「良」「不良」を大きなボタンで選べ、1画面で上から順に進められる。最狭幅の入力は数字キーボードを既定で開く |
| 掲示ページの軽さ | 掲示ページは通信1往復で完結させ、画像を使わずに文字と記号だけで通路の場所を伝える |
| 動線図 | 平面図は SVG で描き、占用物・通路・柵・防護範囲・頭上防護・標識を、色だけでなく線の種類と記号でも区別する |
| 画面の言語 | ウェブアプリのため画面は英語のみとする。文言は設定ファイルに分け、言語パックの追加を妨げない |
| 個人情報 | 氏名・連絡先などの個人の情報は扱わない。点検者の名前も記録しない |
| 案内札 | 案内札の二次元コードには札IDだけを含める。札IDは推測しにくい乱数とする |
| 基準値 | 判定に使う数値は基準値セットから受け取り、計画を作るときに計画へ写す |
| 法令との関係 | 本サービスは道路の占用・使用の許可、交通規制の手続きを置き換えない。掲示ページには常に「現場の係員の指示に従ってください」を併記する |
| 例外処理 | エラーはすべてエラーコードで返し、画面は設定ファイルの文言で表示する。合格しない案を、別の案に自動で切り替えて計画にすること（フォールバック）はしない |
| 追跡 | 各リクエストに追跡IDを付け、Domain Core の各関数の入口と出口で、追跡ID・関数名・結果の種類をログに残す |

## 8. 設計原則

1. 歩行者の通路は、着工前に計画として決め、承認されるまで着工できない。占用と交通処理の計画に、歩行者の動線を後から付け足させない。
2. 通路の幅は、いちばん狭いところで判定する。占用物をよけて横にずれる場合は、ずれられる重なりの幅で判定する。
3. 通路は建物からできるだけ遠い側に取り、防護範囲に入る部分には必ず頭上防護を求める。
4. 車道側の歩行帯は、車道との境を隙間なく柵で区切ることを必須の措置とする。柵のない「車道側へ回避」の案内は不備として扱う。
5. 迂回は横断歩道を使う場合だけ案内する。車道を横切らせる迂回は案内しない。
6. 高齢者・車椅子使用者等の通行は、想定することを既定とする。想定しない場合は理由を残させる。
7. 判定の数値は基準値セットとして外から渡し、承認した計画には使った基準値を写して残す。
8. 毎日の点検は計画から自動で作り、重大な不備は直ちに掲示ページに「通行停止」として出す。点検をしていない日は「未点検」と表示し、通行可と見せない。
9. 案内文は「種類・値」の部品で返し、文言は画面側で組み立てる。

## 9. アーキテクチャ

### 9.1 内部構造

```text
Domain Core ─── Human Interface
                  計画者・確認者向け画面（PCのブラウザ）
                  点検者向け画面・歩行者向け掲示ページ（スマホのブラウザ）
（Machine・Developer・Agent の各インターフェースは本エディションでは実装しない）
```

Domain Core（6章の関数）は TypeScript の純粋なモジュールとし、Hono・D1・画面・現在時刻に依存しない。Workers のハンドラは、D1から現場のデータを読み、Domain Core を呼び、結果を画面の文言に組み立てるだけの薄いアダプタとする。

### 9.2 技術構成

デモ版のため、Cloudflare の簡略構成（Workers Static Assets＋D1）だけで完結させる。外部API・APIキーを使わない。

| 役割 | 採用 |
|---|---|
| 画面とAPI | Workers（TypeScript、strict）＋Hono。静的ファイルは Workers Static Assets |
| データ | D1（毎日 JST 03:00 に全消去） |
| 定期実行 | Cron Triggers（毎日 UTC 18:00 = JST 03:00 にリセット） |
| Bot対策 | ハニーポット（状態を変える全フォームに、人には見えない入力欄を置き、値が入っていたら拒否する） |
| AI | 使わない。判定はすべて数値と条件の比較であり、分類器（Jev）に任せない計算・比較に当たるため、Jev も使わない |
| 平面図 | SVG を Workers 内で組み立てて返す（外部の描画サービスを使わない） |
| 二次元コード | 札IDから Workers 内で生成する（外部の生成サービスを使わない） |
| 型チェック | CI で `tsc --noEmit` を必須とする |

### 9.3 リポジトリ構成

```text
safe-walkway-planner/
├─ LICENSE                 MIT
├─ README.md
├─ src/
│  ├─ core/                Domain Core（6章の関数。外部依存なし）
│  ├─ worker/              Hono のルーティングとD1アクセス（アダプタ）
│  ├─ web/                 画面のテンプレート・SVGの描画・静的ファイル
│  ├─ i18n/en.json         画面の文言
│  └─ samples/             見本の現場の雛形（JSON）
├─ migrations/             D1のスキーマ
└─ test/                   Domain Core の単体テストと画面のテスト
```

## 10. 画面とAPI

### 10.1 画面（英語のみ）

| 画面 | URL | 内容 |
|---|---|---|
| Demo Home | `/` | 見本の現場（11.2）の動線図と、役割の切り替え（Planner・Reviewer・Inspector・Pedestrian）。役割を選ぶと、その画面を開く |
| Planner: Site | `/plan/site` | 現場・歩道区間・建物と頭上・歩行者の状況・迂回の条件の入力（P-01〜P-06） |
| Planner: Occupancy | `/plan/occupancy` | 平面図の上での占用物の入力（P-03） |
| Planner: Evaluate | `/plan/evaluate` | 通路案の評価と動線図、措置と標識の登録、確認に出す（P-07〜P-11） |
| Reviewer | `/review` | 確認待ちの計画の表示、承認・差し戻し（R-01〜R-03） |
| Inspector | `/inspect` | 着工・その日の点検・是正・完了の記録（F-01〜F-04、F-06） |
| Inspector: History | `/inspect/history` | 日ごとの点検の一覧（F-05） |
| Notice | `/n/{markerId}` | 歩行者向けの掲示ページ（W-01〜W-04） |
| Settings | `/settings` | 基準値セットの表示と変更（デモではセッションの中だけで変更できる） |
| About | `/about` | 本サービスの目的、道路の占用・交通規制の手続きを置き換えないこと、デモのデータが毎日消えること、架空のデータであること |

### 10.2 API（画面から呼ぶ内部API）

| 名前 | メソッドとURL | 状態の変更 |
|---|---|---|
| 現場の入力の保存 | `PUT /api/site` | あり |
| 占用物の保存 | `PUT /api/site/occupancies` | あり |
| 通路案の評価 | `POST /api/plan/evaluate` | なし（入力から評価を返すだけ） |
| 計画の保存 | `PUT /api/plans/{planId}` | あり（下書きのみ） |
| 確認に出す | `POST /api/plans/{planId}/submit` | あり |
| 承認・差し戻し | `POST /api/plans/{planId}/approve` ／ `POST /api/plans/{planId}/return` | あり |
| 新しい版の作成 | `POST /api/plans/{planId}/revise` | あり |
| 着工・完了 | `POST /api/site/start` ／ `POST /api/site/complete` | あり |
| 点検の記録 | `POST /api/inspections` | あり |
| 是正の記録 | `POST /api/inspections/{inspectionId}/fixes` | あり |
| 点検の一覧 | `GET /api/inspections/summary` | なし |
| 掲示の内容 | `GET /api/notice/{markerId}` | なし |
| 基準値の変更 | `PUT /api/settings` | あり |
| デモの終了 | `POST /api/session/end` | あり（セッションを無効化する） |

状態を変えるAPIは、SameSite に加えて CSRF トークンを必須とし、ハニーポットの欄に値があれば拒否する。

## 11. デモ版の規定

### 11.1 実装方式

1つのissueのワンショットで実装する。外部API・APIキーを使わず、Workers と D1 だけで完結させる。

### 11.2 認証を持たない体験の作り

- 利用者の認証・認可は設けない。計画者・確認者・点検者の画面も、デモでは誰でも開ける。
- 初めて訪れたときにセッションを発行し、見本の現場（静的ファイルとして同梱した雛形）を、そのセッション専用のデータとして D1 に複製する。
- 体験者は1人で、役割を切り替えながら「計画者」「確認者」「点検者」「歩行者」を試す。デモでは、計画者と確認者が同じ人になることを許す。
- 見本の現場は、課題定義書の事象に合わせて次のように作る。数値はすべて架空の見本値とする。
  - 長さ 40 m、歩道幅 2.4 m の歩道区間。縁石に段差あり。車道幅 7.0 m、路肩に駐車あり（幅 2.0 m）
  - 建物側に仮囲い（奥行き 1.4 m、区間の全長）。その足元の歩道側に、ブロックの列（奥行き 0.3 m、s = 10〜30 m）。縁石側に既存の街路樹の植えます（長さ 1.0 m、奥行き 0.6 m、s = 34〜35 m）。区間の両端の外の歩道は、有効幅 2.4 m
  - 工事部分の最高の高さ 15 m、外壁の劣化あり、防護棚なし、屋根付き通路なし
  - 歩行者の多い箇所、高齢者・車椅子使用者等の通行を想定
  - 区間の両端から 30 m と 45 m の位置に信号のある横断歩道。反対側の歩道の有効幅 2.0 m、段差は解消済み
  - 歩行者向けに「車道側へ回避」の標識が、区間の開始側に置かれている
  - 基準値セットは1.3節の初期値に、導入先が設定する値として架空の見本値（車両に残す最小幅 3.0 m、横断箇所までの最大距離 50 m、案内標識の距離 10 m、許容差 0.10 m、締め切り時刻 08:00）を入れる
- この見本では、初期状態で案Aは仮囲い・ブロック・植えますの位置で幅が足りず不合格（いちばん狭いところで 0.4 m）、案Bは柵・駐車の禁止・スロープ・頭上防護（防護棚1段で張り出しが仮設歩行帯の外側の端まで届くもの、または屋根付き通路）の措置待ち、案Dは合格（追加の歩行距離 89 m）となり、推奨は案Bとなる。歩行者向けの「車道側へ回避」の標識は不備として出る。体験者は占用物を動かしたり措置を加えたりして、評価が変わる様子を確かめられる。

### 11.3 セッション・Cookie

| 項目 | 規定 |
|---|---|
| Cookie属性 | `__Host-` 接頭辞、HttpOnly、Secure、SameSite=Lax、Path=/ |
| セッションID | 暗号論的乱数で256ビット以上。サーバー側で毎回検証し、送られた値をそのまま信用しない |
| 出力の禁止 | セッションIDをURL・ログ・画面に出力しない |
| 有効期限 | 無操作30分で失効。発行から最長12時間で失効 |
| 終了 | 「End demo」でサーバー側のセッションと、そのセッションの全データを削除する |
| 毎日のリセット | JST 03:00 にセッションを含む全データを消去する。リクエスト時にも、セッションの発行時刻が直近の JST 03:00 より前なら無効として扱う |
| オーナーキー | 全テーブルに `owner_session_id` を持たせ、すべての読み書きをそのセッションの行に限る。札IDが他のセッションのものなら、存在しない札と同じ応答にする |
| 掲示ページ | 掲示ページ `/n/{markerId}` も、札を作ったセッションからだけ開ける（デモでは歩行者の役も同じ体験者が試すため）。他のセッションからは存在しない札と同じ応答にする |
| 出力のエスケープ | 画面に出す値（現場名・理由・差し戻しの理由を含む）は必ずエスケープする |

### 11.4 データベース

D1 を使う。全データは JST 03:00 に消去する。見本の現場の雛形はデータベースではなく静的ファイル（JSON）として同梱し、消去の対象にしない。

### 11.5 個人情報

特定の個人を識別できる情報（氏名・生年月日・メールアドレス・住所・電話番号）は扱わない。現場名・理由の欄には架空の内容を入れるよう画面で案内する。点検者・確認者の名前は記録せず、役割だけを記録する。

### 11.6 AI機能

本課題の判定は、寸法・高さ・条件の比較と、経路の計算であり、分類・要約・生成の処理を含まない。よってAI機能は持たない。判定はすべて6章の決定的な計算で行う。

## 12. ER図

```mermaid
erDiagram
    SESSION ||--o{ SITE : owns
    SESSION ||--o| SETTINGS : owns
    SITE ||--|| SEGMENT : faces
    SEGMENT ||--o{ OCCUPANCY : has
    SITE ||--|| OVERHEAD : has
    OVERHEAD ||--o{ SHELF_TIER : has
    SITE ||--o| DETOUR_CONDITION : has
    SITE ||--o{ PLAN : has
    PLAN ||--o{ PLAN_MEASURE : includes
    PLAN ||--o{ SIGN : places
    PLAN ||--o{ CHECK_ITEM : yields
    SITE ||--o{ MARKER : has
    SITE ||--o{ INSPECTION : has
    INSPECTION ||--o{ INSPECTION_RESULT : records
    CHECK_ITEM ||--o{ INSPECTION_RESULT : checked_by
    INSPECTION_RESULT ||--o| FIX : fixed_by

    SESSION {
        text id PK "random 256bit never output"
        text csrf_token
        int created_at
        int last_seen_at
    }
    SETTINGS {
        text owner_session_id PK
        text values_json "criteria set"
        int updated_at
    }
    SITE {
        text id PK
        text owner_session_id FK
        text label "fictional"
        text status "planning ready working completed"
        text period_start
        text period_end
        int open_at_night
        text approved_plan_id
    }
    SEGMENT {
        text site_id PK
        text owner_session_id FK
        real length_m
        real sidewalk_width_m
        int curb_step
        real carriageway_width_m
        real parking_width_m
        real outside_width_m
        int busy
        int accessible_expected
        text accessible_reason
    }
    OCCUPANCY {
        text id PK
        text owner_session_id FK
        text site_id FK
        text kind "hoarding block material scaffold fixed"
        real s1
        real s2
        real y1
        real y2
    }
    OVERHEAD {
        text site_id PK
        text owner_session_id FK
        real work_height_max_m
        int facade_deteriorated
        real scaffold_headroom_m
        int covered_walkway
        real roof_headroom_m
    }
    SHELF_TIER {
        text id PK
        text owner_session_id FK
        text site_id FK
        real height_m
        real reach_y_m
    }
    DETOUR_CONDITION {
        text site_id PK
        text owner_session_id FK
        real start_crossing_m
        real end_crossing_m
        text crossing_kind "signalized marked none"
        real opposite_width_m
        int step_free
    }
    PLAN {
        text id PK
        text owner_session_id FK
        text site_id FK
        int version
        text status "draft submitted returned approved superseded"
        text route "A B D"
        real walkway_width_m
        text reason
        text return_reason
        text evaluation_json
        text criteria_snapshot_json
        int submitted_at
        int decided_at
    }
    PLAN_MEASURE {
        text id PK
        text owner_session_id FK
        text plan_id FK
        text kind
        real s1
        real s2
    }
    SIGN {
        text id PK
        text owner_session_id FK
        text plan_id FK
        real s
        real y
        text audience "pedestrian vehicle"
        text content "route detour avoid_to_carriageway roadwork width_reduction"
    }
    CHECK_ITEM {
        text id PK
        text owner_session_id FK
        text plan_id FK
        text kind
        text severity "critical fix_today"
        int sort_order
    }
    MARKER {
        text id PK "random in QR code"
        text owner_session_id FK
        text site_id FK
        text end_side "start end"
    }
    INSPECTION {
        text id PK
        text owner_session_id FK
        text site_id FK
        text plan_id FK
        text date_jst
        real min_width_m
        text verdict "ok fix_today stop"
        int recorded_at
    }
    INSPECTION_RESULT {
        text id PK
        text owner_session_id FK
        text inspection_id FK
        text check_item_id FK
        text result "good bad"
    }
    FIX {
        text id PK
        text owner_session_id FK
        text inspection_result_id FK
        int fixed_at
    }
```

計画の `criteria_snapshot_json` には、計画を作ったときの基準値セットを写して持つ。承認済みの計画の判定と点検の判定は、この写しで行う。

## 13. DFD

```mermaid
flowchart LR
    Planner(["Planner"])
    Reviewer(["Reviewer"])
    Inspector(["Inspector"])
    Pedestrian(["Pedestrian"])
    Cron(["Cron Trigger JST 03:00"])

    P1["1 Resolve session"]
    P2["2 Validate input and evaluate routes"]
    P3["3 Assemble plan and review"]
    P4["4 Build checklist and judge inspections"]
    P5["5 Build notice"]
    P6["6 Daily reset"]

    T[("Sample site template static JSON")]
    D1[("D1 session-owned tables")]

    Planner -->|"site, occupancies, overhead, detour"| P1
    Reviewer -->|"approve or return"| P1
    Inspector -->|"results, measured width, fixes"| P1
    Pedestrian -->|"marker id"| P1
    P1 -->|"first visit copy"| T
    T -->|"template"| P1
    P1 -->|"new session rows"| D1
    P1 --> P2
    P1 --> P3
    P1 --> P4
    P1 --> P5
    D1 -->|"site data, criteria"| P2
    P2 -->|"evaluation, route diagram"| Planner
    P2 -->|"evaluation"| P3
    P3 -->|"plan rows, status"| D1
    P3 -->|"plan to review"| Reviewer
    D1 -->|"approved plan"| P4
    P4 -->|"checklist, verdict"| Inspector
    P4 -->|"inspection rows"| D1
    D1 -->|"plan, today verdict"| P5
    P5 -->|"route, status"| Pedestrian
    Cron --> P6
    P6 -->|"delete all rows"| D1
```

## 14. シーケンス図

### 14.1 通路案を評価して確認に出し、承認される

```mermaid
sequenceDiagram
    actor PL as Planner
    actor RV as Reviewer
    participant B as Browser
    participant W as Worker (Hono adapter)
    participant C as Domain Core
    participant D as D1

    PL->>B: Edit occupancies on the plan view
    B->>W: PUT /api/site/occupancies (CSRF, honeypot)
    W->>D: Save rows where owner = session
    PL->>B: Open Evaluate
    B->>W: POST /api/plan/evaluate
    W->>D: Load site data and criteria
    W->>C: validateSegmentInput
    alt Input defects
        C-->>W: Defect list
        W-->>B: Defects from i18n file
    else Valid
        W->>C: requiredClearance, computeSidewalkGaps, widestSidewalkPath
        W->>C: evaluateRouteA, evaluateRouteB, evaluateRouteD, recommendRoute
        W->>C: checkSigns
        C-->>W: Evaluations, recommendation, sign defects
        W-->>B: Evaluation and SVG route diagram
    end
    PL->>B: Select route, add measures, submit
    B->>W: POST /api/plans/{planId}/submit
    W->>C: assemblePlan, transitionPlan(draft, submit)
    alt Plan has defects
        C-->>W: e.g. MEASURE_MISSING, SIGN_DIRECTS_TO_CARRIAGEWAY
        W-->>B: Cannot submit, list of defects
    else OK
        C-->>W: submitted
        W->>D: Save plan with criteria snapshot
        W-->>B: Submitted
    end
    RV->>B: Open Reviewer
    B->>W: POST /api/plans/{planId}/approve
    W->>C: transitionPlan(submitted, approve), transitionSite(planning)
    C-->>W: approved, ready
    W->>C: buildChecklist(plan)
    C-->>W: Check items
    W->>D: Save plan status, site status, check items, supersede older version
    W-->>B: Approved, site ready to start
```

### 14.2 毎日の点検で重大な不備が見つかり、掲示が変わる

```mermaid
sequenceDiagram
    actor IN as Inspector
    actor PE as Pedestrian
    participant W as Worker
    participant C as Domain Core
    participant D as D1

    IN->>W: POST /api/inspections (results, min width, CSRF)
    W->>D: Load approved plan and check items
    W->>C: judgeInspection(record, plan, fixes)
    C-->>W: stop (fence gap) and action
    W->>D: Save inspection and verdict
    W-->>IN: Stop, close walkway, use detour
    PE->>W: GET /n/{markerId}
    W->>C: dailyStatus(date JST, verdict, now, criteria, site status)
    C-->>W: stop
    W->>C: pedestrianGuidance(plan, stop, marker end)
    alt Route D passed
        C-->>W: Detour parts
    else No valid detour
        C-->>W: Follow staff only
    end
    W-->>PE: Notice page
    IN->>W: POST /api/inspections/{id}/fixes
    W->>C: judgeInspection with fixes
    C-->>W: ok
    W->>D: Save new verdict as latest of the day
```

### 14.3 毎日のリセット

```mermaid
sequenceDiagram
    participant T as Cron Trigger
    participant W as Worker
    participant D as D1

    T->>W: Scheduled event UTC 18:00 (JST 03:00)
    W->>D: Delete all rows of all session-owned tables
    W->>D: Delete all sessions
    Note over W,D: Sample template stays as static JSON
```

## 15. クラス図

```mermaid
classDiagram
    class CriteriaSet {
        +number minWidthNotAccessible
        +number minWidthAccessible
        +number minWidthBusy
        +number minHeadroom
        +number protectionDistanceMin
        +number protectionAngleDeg
        +number shelfOneTierHeight
        +number shelfTwoTierHeight
        +number lowestShelfMaxGap
        +number minVehicleLaneWidth
        +number maxCrossingDistance
        +number signAdvanceDistance
        +number widthTolerance
        +string inspectionDeadlineJst
    }
    class Segment {
        +number length
        +number sidewalkWidth
        +boolean curbStep
        +number carriagewayWidth
        +number parkingWidth
        +number outsideWidth
        +boolean busy
        +boolean accessibleExpected
        +string accessibleReason
    }
    class Occupancy {
        +OccupancyKind kind
        +number s1
        +number s2
        +number y1
        +number y2
    }
    class Overhead {
        +number workHeightMax
        +boolean facadeDeteriorated
        +number scaffoldHeadroom
        +boolean coveredWalkway
        +number roofHeadroom
        +ShelfTier[] tiers
    }
    class ShelfTier {
        +number height
        +number reachY
    }
    class DetourCondition {
        +number startCrossing
        +number endCrossing
        +CrossingKind crossingKind
        +number oppositeWidth
        +boolean stepFree
    }
    class Gap {
        +number ya
        +number yb
        +width() number
    }
    class SidewalkPath {
        +Gap[] gaps
        +number bottleneckWidth
        +number bottleneckS
    }
    class RouteEvaluation {
        +RouteKind route
        +Verdict verdict
        +string[] shortfalls
        +Measure[] measures
        +number walkwayWidth
        +number extraWalkDistance
    }
    class Measure {
        +MeasureKind kind
        +number s1
        +number s2
    }
    class Sign {
        +number s
        +number y
        +Audience audience
        +SignContent content
    }
    class Plan {
        +number version
        +PlanStatus status
        +RouteKind route
        +string reason
        +RouteEvaluation[] evaluations
        +Measure[] measures
        +Sign[] signs
        +CriteriaSet criteriaSnapshot
    }
    class CheckItem {
        +CheckKind kind
        +Severity severity
    }
    class Inspection {
        +string dateJst
        +number minWidth
        +Map results
        +InspectionVerdict verdict
    }
    class DomainCore {
        +validateSegmentInput()
        +requiredClearance()
        +computeSidewalkGaps()
        +widestSidewalkPath()
        +protectionReach()
        +requiredOverheadProtection()
        +isUnderProtection()
        +evaluateRouteA()
        +evaluateRouteB()
        +evaluateRouteD()
        +recommendRoute()
        +checkSigns()
        +assemblePlan()
        +transitionPlan()
        +transitionSite()
        +buildChecklist()
        +judgeInspection()
        +dailyStatus()
        +pedestrianGuidance()
        +summarizeInspections()
    }
    class WorkerAdapter {
        +handleRequest()
        +loadSessionData()
        +renderSvg()
        +renderI18n()
    }

    Segment "1" o-- "*" Occupancy
    Overhead "1" o-- "*" ShelfTier
    SidewalkPath "1" o-- "*" Gap
    Plan "1" o-- "*" RouteEvaluation
    Plan "1" o-- "*" Measure
    Plan "1" o-- "*" Sign
    Plan "1" *-- "1" CriteriaSet
    Plan "1" o-- "*" CheckItem
    Inspection "*" --> "1" Plan
    DomainCore ..> Segment
    DomainCore ..> Overhead
    DomainCore ..> DetourCondition
    DomainCore ..> CriteriaSet
    DomainCore ..> SidewalkPath
    DomainCore ..> Plan
    DomainCore ..> Inspection
    WorkerAdapter --> DomainCore
```

## 16. 状態遷移図

### 16.1 計画

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted: submit (no defects)
    Submitted --> Approved: approve
    Submitted --> Returned: return (reason required)
    Returned --> Draft: revise same version
    Approved --> Superseded: newer version approved
    Superseded --> [*]
```

承認済みの版そのものは変更されない。承認後に条件を変えるときは、承認済みの版を複製した新しい版を Draft から始める。

### 16.2 現場

```mermaid
stateDiagram-v2
    [*] --> Planning
    Planning --> Ready: plan approved
    Ready --> Working: start
    Planning --> Planning: start rejected NO_APPROVED_PLAN
    Working --> Completed: complete
    Completed --> [*]
```

### 16.3 その日の掲示の状況

```mermaid
stateDiagram-v2
    [*] --> NotYetInspected: day starts JST
    NotYetInspected --> Missed: deadline passed
    NotYetInspected --> Ok: inspection all good
    NotYetInspected --> FixToday: non-critical bad
    NotYetInspected --> Stop: critical bad
    Missed --> Ok: late inspection all good
    Missed --> FixToday: late inspection non-critical bad
    Missed --> Stop: late inspection critical bad
    FixToday --> Ok: fixes recorded
    Stop --> FixToday: critical fixed, non-critical left
    Stop --> Ok: all fixed
    Ok --> Stop: re-inspection critical bad
    Ok --> [*]: day ends
    FixToday --> [*]: day ends
    Stop --> [*]: day ends
    Missed --> [*]: day ends
```

### 16.4 セッション

```mermaid
stateDiagram-v2
    [*] --> Active: first visit, copy sample site
    Active --> Active: request within limits
    Active --> Expired: idle 30 min or 12 h passed
    Active --> Ended: End demo
    Active --> Reset: JST 03:00
    Expired --> [*]
    Ended --> [*]
    Reset --> [*]
```

## 17. ユースケース図

```mermaid
flowchart LR
    PL(["Planner"])
    RV(["Reviewer"])
    IN(["Inspector"])
    PE(["Pedestrian"])

    subgraph System["safe-walkway-planner"]
        U1(("Enter site, segment, occupancies"))
        U2(("Enter overhead and detour conditions"))
        U3(("Evaluate route options"))
        U4(("View route diagram"))
        U5(("Place signs"))
        U6(("Submit plan"))
        U7(("Revise plan"))
        U8(("Approve or return plan"))
        U9(("Record start and completion"))
        U10(("Record daily inspection"))
        U11(("Record fixes"))
        U12(("View inspection history"))
        U13(("View notice page"))
        U14(("Change criteria set"))
    end

    PL --- U1
    PL --- U2
    PL --- U3
    PL --- U4
    PL --- U5
    PL --- U6
    PL --- U7
    PL --- U14
    RV --- U8
    RV --- U4
    IN --- U9
    IN --- U10
    IN --- U11
    IN --- U12
    PE --- U13
    U6 -.->|include| U3
    U3 -.->|include| U4
    U10 -.->|include| U11
```

## 18. 対象外

- 道路の占用・使用の許可申請、交通規制の届出の作成と提出
- 工事車両の動線、資材の搬入計画、車両向けの交通処理の設計
- 外壁そのものの調査・補修の設計
- 歩行者の通行量の計測（歩行者の多い箇所かどうかは計画者が入力する）
- 現場の写真の保存と解析
- 複数の歩道区間を持つ現場（角地など）。デモ版は1現場1区間とする
