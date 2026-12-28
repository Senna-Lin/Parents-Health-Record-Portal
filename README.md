# 父親血壓監測

使用 Node.js 24，執行 `npm ci`。在 `.env.local` 設定
`VITE_FATHER_SPREADSHEET_ID`，值取自父親試算表網址的 /d/ 與 /edit 之間。
執行 `npm run dev`，使用具有檢視權限的 Google 帳戶登入。

網站僅以 spreadsheets.readonly 權限讀取「表單回應 2」及「異常通知歷史」。
第一列需包含 Date、Time、Systolic blood pressure、Diastolic blood pressure 和 Heart rate。
量測時間採試算表顯示的年月日與時間，支援上午、下午及 24 小時制。
首頁與歷史清單依量測時間由新到舊排列。同一時間的回應以較下方的列優先。
母親歷史資料留在原試算表。郵件通知由原有 Apps Script 負責。

執行 `npm test` 可離線測試模擬資料。`npm run build` 會先執行 TypeScript 檢查與測試。
GitHub Pages 透過 main 分支的部署工作流程建置，需設定同名的父親試算表 Secret。
Vite 會將 ID 嵌入公開的前端檔案。請使用 Google 帳戶權限控管試算表，勿公開表單回應。

## 登入與重試

Google 權杖只保留在分頁記憶體。重新整理或收到 401 後，請重新登入。
一般同步錯誤會保留上次成功的量測，可按「重新同步」。警報歷史讀取失敗會獨立提示。
歷史清單只顯示對象為父親的警報，表中的寄送狀態不代表收件人已收到郵件。

## Gemini 趨勢分析

GitHub Pages 僅提供靜態檔案，畫面會說明 AI 分析無法使用。趨勢圖仍可使用。
本機 Express 後端可透過伺服器環境變數 `GEMINI_API_KEY` 啟用分析，勿使用 VITE 前綴。
使用 `npm run dev` 或建置後執行 `npm start`，開啟
`http://127.0.0.1:3000/Parents-Health-Record-Portal/`。預設只監聽本機。
設定檢查僅確認後端有金鑰。按下分析才會送出最近最多 100 筆時間、血壓、心跳。
後端沒有對外服務的帳戶驗證機制，請勿直接公開。
