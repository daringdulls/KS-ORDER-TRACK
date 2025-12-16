# Kingsports Order App

Simple order form for Kingsports sublimation printing.

Backend (Node/Express) serves a static frontend and provides two API endpoints.

Quick start:

1. Open a terminal and run:

   cd backend
   npm install
   npm start

2. Open http://localhost:3000 in your browser.

API:

GET /api/init
POST /api/save-order

Orders are stored in `backend/orders.json` as an array.

To extend:
- Replace file storage with a real database or Google Sheets API.
- Add PDF generation and update pdfUrl in the response.
- Add an admin view to list orders.

Admin:

After starting the server, open http://localhost:3000/admin.html to view orders.
From the admin page you can view order JSON and download PDF or Excel exports for any saved order.

Dependencies:
- This project now uses `pdfkit` and `exceljs` to generate exports. Run `npm install` in the `backend` folder to install them.
