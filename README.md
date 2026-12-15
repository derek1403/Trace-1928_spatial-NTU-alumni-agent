# 尋跡 1928

[進入 3D 校園](https://ntu-challengers.pages.dev/)　·　[開發原始碼](website/)　·　[正式網站版本](https://github.com/derek1403/Trace-1928_spatial-NTU-alumni-agent/tree/web-release)

從校門沿椰林大道走到傅鐘，和一位虛構的學長聊天，替他讀碑，拼回校園的老照片。劇本模式可以直接遊玩。自由對話使用玩家自己的 Claude API 額度。

## 我想做什麼？

| 工作 | 從這裡開始 |
|---|---|
| 第一次加入專案 | [工作區、分支與流程圖](README/架構與安裝.md) · [安裝步驟](README/架構與安裝.md#安裝) |
| 找到要修改的檔案 | [content 完整目錄與修改對照表](README/內容地圖.md) |
| 了解人設和史料如何進入遊戲 | [Markdown 與 JSON 實例](README/人設與史料範例.md) · [傅鐘修訂紀錄](README/傅鐘修訂紀錄.md) |
| 動手更新 | [A 補史料](README/四種更新情境.md#a) · [B 換建築](README/四種更新情境.md#b) · [C 改角色](README/四種更新情境.md#c) · [D 改遊戲機制](README/四種更新情境.md#d) |
| 編輯對話或加入新 NPC | [NPC 與史料維護](README/NPC與史料.md) |
| 測試、上線或回復版本 | [六個操作入口、Git 指令與故障排查](README/更新與發布.md) |

日常開發從 **01_開發區（main）** 開始。測試完成後，由發布工具更新 **03_正式發布區/Pages（web-release）**。Cloudflare Pages 隨正式分支部署。模型、貼圖與音訊依 [R2 變更清單](README/更新與發布.md#素材更新) 另行上傳。

[早期 AI Agent 研究封存](99_Archive/) · [授權條款](LICENSE)
