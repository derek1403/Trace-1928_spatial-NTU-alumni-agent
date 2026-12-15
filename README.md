# 尋跡 1928

[進入 3D 校園](https://ntu-challengers.pages.dev/)　／　[編輯 NPC 與史料](Readme/NPC與史料.md)　／　[測試及發布操作](Readme/更新與發布.md)　／　[早期 Agent 研究](Agent原型.md)

從校門走到傅鐘，向虛構的學長提問，再替他讀一塊碑。遊戲用固定規則核對任務，保留不需金鑰的劇本路線。選擇自由對話後，玩家瀏覽器會將角色設定、相關資料與對話直接送到 Anthropic，使用玩家自己的 Claude API 額度。

## 從哪裡開始改？

| 想做的事 | 在 main 開啟 | 驗收時看什麼 |
|---|---|---|
| 核對新的傅鐘史料 | [傅鐘資料](website/content/history/fuzhong.json) | 史料卡及學長的回答限制 |
| 改學長的語氣 | [人設](website/content/npc/bell_senior/persona.md)、[規則](website/content/npc/bell_senior/rules.md) | AI 模式的追問與年代範圍 |
| 改劇本與照片線索 | [固定對話](website/content/dialogue)、[任務](website/content/quests) | 劇本模式，分別試答對和答錯 |
| 修改操作與關卡 | [遊戲程式](website/game) | 開發版及打包版各跑一次 |
| 更新模型或音訊 | [素材處理方式](Readme/更新與發布.md#素材更新) | 核對 R2 變更檔及實際載入 |

## 一個儲存庫，兩個工作目錄

```text
Trace1928/
├─ 01_開發區/                      Git main，日常開發從這裡開始
│  ├─ README.md、Readme/           合作與更新說明
│  ├─ website/
│  │  ├─ content/                  Markdown 人設、JSON 史料和故事
│  │  ├─ game/                     AI 接口、Three.js、角色、任務判斷
│  │  ├─ assets/                   首頁圖片
│  │  ├─ tools/serve.py            開發伺服器
│  │  └─ index.html
│  ├─ tools/                       打包、輸出、檢查和 Git 發布
│  ├─ launchers/                   操作入口範本
│  └─ agents/、data/、src/、eval/   早期 Python Agent 與實驗
├─ 02_本機測試區/                  本機生成
│  ├─ current/website/             含素材的測試版
│  ├─ current/reports/             來源指紋、貼圖與檔案清單
│  ├─ previous/                    前一次打包
│  └─ exports/時間戳/              分流後的 Pages 與 R2
├─ 03_正式發布區/
│  ├─ Pages/                       Git web-release，只放可公開的網站
│  ├─ R2/                          models、textures、audio
│  └─ R2-changes.json              待上傳及已停用的素材路徑
├─ 04_工具與來源/                  維護者本機的資料夾連結
├─ 05_版本備份/                    先前發布檔、R2 基準
└─ 01 至 06 的批次檔               在此執行，不必切換 Git 分支
```

**main 保存開發來源，web-release 保存可直接部署的成品。** 兩者檔案結構不同，請勿把兩個分支整支互相合併。協作者從 main 開工作分支，審查後合回 main。發布者以打包結果更新 [web-release](https://github.com/derek1403/Trace-1928_spatial-NTU-alumni-agent/tree/web-release)。只有推送正式分支會更新正式站。勿將私人訪談、帳戶資訊、API 金鑰或未獲公開授權的素材提交到任何公開分支。

## 開發者如何發布

```text
修改 main/website ──────────┐
Blender 匯出 GLB ───────────┴─ 本機開發 8765
                                ↓
                          打包、校驗、預覽 8770
                                ↓
                   確認 main 已提交並推送，準備上傳
                         ┌──────┴──────┐
                   新增或變更素材       網站程式及內容
                         ↓              ↓
                   先上傳至 R2     推送 web-release
                                        ↓
                              Cloudflare Pages 自動部署
                                        ↓
                                比對正式站與本機清單
```

## 玩家開啟網址後

```text
瀏覽器 ── 網頁、遊戲 JS、角色 Markdown 和 JSON ── Pages 既有部署
   ├──── 模型、貼圖、音訊 ── Worker 檢查路徑 ── GAME_MEDIA ── R2
   └──── 自由提問 ── Anthropic Messages API ── 逐段顯示回答
```

Pages 專案叫 ntu-challengers，R2 儲存桶叫 ntu-challengers-assets。Worker 透過綁定名稱 GAME_MEDIA 存取桶內允許供應的檔案。R2 關閉整桶公開存取，已列入清單的遊戲資源仍可從正式站讀到。GitHub 參與發布，玩家載入的是已發布的版本。

## 第一次在 Windows 建立工作區

在一個空白的 Trace1928 資料夾中開啟 PowerShell。需要 Git、Python 3.11 以上，背景瀏覽器驗收另需 Chrome。

```powershell
git clone -b main https://github.com/derek1403/Trace-1928_spatial-NTU-alumni-agent.git 01_開發區
git clone -c core.autocrlf=false --single-branch -b web-release https://github.com/derek1403/Trace-1928_spatial-NTU-alumni-agent.git 03_正式發布區/Pages
py -3 -m pip install -r 01_開發區/tools/requirements.txt
py -3 -X utf8 01_開發區/tools/setup_local.py
py -3 -X utf8 01_開發區/tools/get_audio.py
```

正式發布者才需要第二個 clone。音訊從公開站下載並核對雜湊，既有檔案會保留。完整建模來源須另外向維護者取得，請把 blender_test 放在 Trace1928 旁，或設定 TRACE_MODELS 指向含 ntu 與 video2building 的目錄。取得原始模型前可以先編輯文字並執行內容檢查，或直接體驗公開站。04 的本機連結只為方便瀏覽，工具不依賴這些連結。

早期 Python 系統的安裝說明與歷史指標另見 [Agent 原型](Agent原型.md)。該文件記載早期規劃，無法代表目前網頁版的執行方式。
