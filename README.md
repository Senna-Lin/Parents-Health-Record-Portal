# 父親血壓監測

使用 Node.js 24，執行 `npm ci`。在 `.env.local` 設定
`VITE_FATHER_SPREADSHEET_ID`，值取自父親試算表網址的 /d/ 與 /edit 之間。
執行 `npm run dev`，使用具有檢視權限的 Google 帳戶登入。

網站僅以 spreadsheets.readonly 權限讀取「表單回應 2」。
第一列需包含 Date、Time、Systolic blood pressure、Diastolic blood pressure 和 Heart rate。
量測時間採試算表顯示的年月日與時間，支援上午、下午及 24 小時制。
首頁與歷史清單依量測時間由新到舊排列。同一時間的回應以較下方的列優先。
母親歷史資料留在原試算表。郵件通知由原有 Apps Script 負責。

執行 `npm test` 可離線測試模擬資料。`npm run build` 會先執行 TypeScript 檢查與測試。
GitHub Pages 透過 main 分支的部署工作流程建置，需設定同名的父親試算表 Secret。
Vite 會將 ID 嵌入公開的前端檔案。請使用 Google 帳戶權限控管試算表，勿公開表單回應。
