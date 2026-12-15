# NPC 與史料維護

[回到專案](../README.md)　／　[如何測試與上線](更新與發布.md)

所有相對路徑從 [website/content](../website/content) 起算。先改現有內容，再看需不需要改程式。Markdown 使用 UTF-8 純文字，JSON 使用雙引號，不加註解或尾逗號。放進網站的內容，玩家都能下載，請去除私信、姓名、逐字稿中的個資和金鑰。

## 找到要改的檔案

| 對象 | 路徑 | 影響範圍 |
|---|---|---|
| 傅鐘學長 | [persona.md](../website/content/npc/bell_senior/persona.md)、[rules.md](../website/content/npc/bell_senior/rules.md) | AI 的身分、口氣、年代與回答限制 |
| 學長名字及年代標籤 | [profile.json](../website/content/npc/bell_senior/profile.json) | 對話框。出場位置仍由 game/story.js 的 TARGET 決定 |
| 傅鐘史實 | [fuzhong.json](../website/content/history/fuzhong.json) | 畫面卡片及學長的 AI 提示詞 |
| 舊總圖史實 | [old_library.json](../website/content/history/old_library.json) | 館內史料卡。學長在傅鐘時不會收到整份館史 |
| 學長主線 | [bellTalk](../website/content/dialogue/bellTalk.json)、[libTalk](../website/content/dialogue/libTalk.json)、[litTalk](../website/content/dialogue/litTalk.json) | 傅鐘、校史館、文學院的固定台詞與選項，部分任務兩種模式共用 |
| 校史館問答 | [libraryQuestions](../website/content/dialogue/libraryQuestions.json)、[libraryGreetings](../website/content/dialogue/libraryGreetings.json) | 進場台詞、可追問的題目及節點 |
| 跳舞校友 | [人設](../website/content/npc/dancer/persona.md)、[選項和狀態](../website/content/dialogue/dance.json)、[固定回答](../website/content/dialogue/dancerReplies.json) | AI 會附上當前進度與是否已拾得照片。固定回答由 dance 的動作鍵選取 |
| 阿風與阿颱 | [drivers.json](../website/content/dialogue/drivers.json) | 車隊對話、交換駕駛和天氣提示，使用固定劇本 |
| 總圖事件 | [libraryMeeting.json](../website/content/dialogue/libraryMeeting.json) | 每列依序為原音軌秒數、說話者編號、字幕。改文字不會重錄聲音 |
| 任務目標、碑文、情書和謎題 | [route.json](../website/content/quests/route.json)、[campus.json](../website/content/quests/campus.json) | 目標文字與故事內容。通關、碰撞、獎勵與切換條件仍在遊戲 JS |

## 範例一　校史館補充了敲鐘制度

1. 在 fuzhong.json 找 count，保留這個鍵名，更新 text 和 source。寫清楚出處及可確認的年代。一次紀念會的敲鐘紀錄不能推算每一天的鐘聲。
2. 若資料只適合展示、不希望放入傅鐘自由對話，為該項增加 "forAI": false。此設定不會隱藏公開檔案。
3. 檢查 rules.md 的年代限制，以及 bellTalk.json 的 count.text。固定台詞不會自動改寫。現在兩處都避免斷定那一整代必定由人拉鐘。
4. 在劇本模式問「聽說傅鐘敲 21 響？」核對右邊卡片。另在 AI 模式問「你當時每天看到誰去拉鐘？」檢查有無無據的細節。第二項會使用自己的 API 額度。

新增一張史料時，參考以下物件格式。需將新鍵加進原有 JSON 物件，並在對話節點設定相同的 card 值，卡片才會在該段劇本出現。

```json
{
  "example": {
    "title": "碑文的用字",
    "text": "現場碑文寫的是「沉思」。",
    "source": "2026 年 10 月 19 日現場照片",
    "forAI": true
  }
}
```

## 範例二　調整一次問答

修改 bellTalk.json 的 start.text 也會改學長的開場記憶，請保留 persona.md 的 {{opener}}。對話節點的 text 是角色說的話，choices 中的 label 是玩家看到的選項。next 指向下一個節點，onward 是程式依進度判斷的特殊出口。若只潤飾文字，保留 next、when、quest、hist、wx、end 等控制欄位。campus.json 內的 {name} 和 {n} 會在遊玩時代入。改碑文也要核對選項、答對節點及 route.json 的 aiAnswer。

## 範例三　新增一名角色

1. 在 npc 內建立角色目錄，準備人設、資料出處和對話。只有需要自由問答的角色才需要 AI 指示。把新增檔案逐一登記在 [manifest.json](../website/content/manifest.json)，用未使用的英數鍵名與相對路徑。
2. [content.js](../website/game/content.js) 會讀清單，載入後可由 content.鍵名 取得內容。打包工具只複製已登記的內容檔。新檔名本身不會讓角色出現。
3. 參考 [main.js](../website/game/main.js) 的 talkDancer、dancerReply 和 [dancer.js](../website/game/dancer.js)，安排出場座標、外觀、互動範圍、進度條件與離開行為。角色的對話歷史應分開，避免共用上一位角色的身分。依需求更新 [validate.py](../tools/validate.py)。
4. 沿用現有模型時可以只發網站版本。增加新的 GLB、外部貼圖或音訊時，按[素材更新](更新與發布.md#素材更新)操作。

## 檢查內容是否真的生效

在 01_開發區 執行以下命令。第一行檢查資料結構、卡片來源及對話指向。第二行在有完整模型與打包版時，用背景 Chrome 檢查開發版與打包版的學長開場、史料卡及讀碑委託，不呼叫付費 API。

```powershell
py -3 -X utf8 tools/validate.py
py -3 -X utf8 tools/smoke.py
```

修改內容後要重新整理並開一段新對話。若開發版有變、預覽版沒變，請重新打包。若預覽版有變、正式站沒變，請對照 web-release 的提交與 Cloudflare 的 Production 版本。舊的 game/dancer.md 已移至 content/npc/dancer/persona.md。[早期原型](../99_Archive/) 的 agents/ 和 data/corpus/ 並未自動匯入遊戲。
