# BloodLink — Backend API Server

Express 5 + TypeScript + MongoDB/Mongoose REST API powering the **BloodLink** blood donation platform (Assignment-10).

## Purpose
BloodLink connects blood donors, patients, volunteers, and administrators across all 64 districts of Bangladesh. This backend handles authentication, role-based access control (RBAC), blood donation request workflows, donor search, SSLCommerz community funding, dashboard analytics aggregations, contact submissions, and an AI-powered blood donation assistant.

## Live URL
- **API Base URL:** `https://your-backend-deployment-url.vercel.app` *(update after deployment)*
- **Frontend Live URL:** `https://your-frontend-deployment-url.vercel.app` *(update after deployment)*

## Key Features
- **Authentication & Security:** BetterAuth (MongoDB adapter) + JWT (`Bearer` token and `httpOnly` cookie) + `bcryptjs` password hashing.
- **Role-Based Access Control (RBAC):** `donor`, `volunteer`, and `admin` roles with `verifyJWT`, `requireRole`, and `requireActiveUser` middlewares.
- **User & Donor Management:** Profile get/update (locked email & role), public active donor search by blood group/district/upazila, and admin user management (filter, paginate, block/unblock, promote to volunteer/admin).
- **Blood Donation Requests:** Full donor CRUD with active-user check, public pending list, private details, confirm donation (`pending` → `inprogress`), status transitions (`done` / `canceled`), and volunteer status-only enforcement.
- **SSLCommerz Community Funding:** Payment initiation + `success` / `fail` / `cancel` callback persistence + total funding calculation.
- **Analytics & Aggregations:** MongoDB aggregation pipelines for total donors, total funding, total requests, and daily/weekly/monthly trend series.
- **AI Blood Donation Chatbot:** Google Gemini API integration with a curated blood donation fallback and mandatory healthcare consultation disclaimer.
- **Production Readiness:** Multi-origin CORS support, centralized error handling (`AppError`, Mongoose validation/cast/duplicate-key normalization), and `/health` DB status check.

## Main API Endpoints
- `GET /health` — Server & MongoDB connection status
- `POST /api/auth/register` | `POST /api/auth/login` | `POST /api/auth/logout` | `GET /api/auth/me`
- `GET /api/users/search` (Public) | `GET /api/users/profile` | `PATCH /api/users/profile`
- `GET /api/users` | `PATCH /api/users/:id/status` | `PATCH /api/users/:id/role` (Admin)
- `GET /api/donation-requests/pending` (Public) | `POST /api/donation-requests` (Active user)
- `GET /api/donation-requests/recent` | `GET /api/donation-requests/my` | `GET /api/donation-requests/all` (Admin/Volunteer)
- `GET /api/donation-requests/:id` | `PATCH /api/donation-requests/:id` | `PATCH /api/donation-requests/:id/donate` | `PATCH /api/donation-requests/:id/status` | `DELETE /api/donation-requests/:id`
- `GET /api/funds` | `POST /api/funds/create-payment` | SSLCommerz callbacks
- `GET /api/stats/dashboard` (Admin/Volunteer)
- `POST /api/chatbot` | `POST /api/contact`

## NPM Packages Used
- `express` (`^5.3.0`) — HTTP server & routing
- `mongoose` (`^9.13.6`) & `mongodb` (`^7.10.1`) — MongoDB ODM & driver
- `better-auth` — Authentication framework with MongoDB adapter
- `jsonwebtoken` & `bcryptjs` — JWT signing/verification & password hashing
- `cors` & `dotenv` — Cross-origin resource sharing & environment configuration
- `typescript`, `tsx`, `nodemon` — Type-safe development & build tooling

## Environment Variables (`backend/.env`)
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=your_mongodb_connection_uri
CLIENT_URL=http://localhost:3000
SERVER_URL=http://localhost:5000
JWT_SECRET=your_strong_jwt_secret
JWT_EXPIRES_IN=7d
BETTER_AUTH_SECRET=your_strong_better_auth_secret
SSLCOMMERZ_STORE_ID=your_sslcommerz_store_id
SSLCOMMERZ_STORE_PASSWORD=your_sslcommerz_store_password
SSLCOMMERZ_IS_LIVE=false
GEMINI_API_KEY=your_google_gemini_api_key
```

## Scripts
```bash
npm run dev    # Start development server with tsx + nodemon
npm run build  # Typecheck and compile with TypeScript
npm run start  # Start production server
```
