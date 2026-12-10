# VoiceAI Civic Assistant

A civic complaint reporting and community assistance web application built with Node.js, Express and MongoDB.

## Features

- Citizen registration and login endpoints
- Civic complaint submission and listing
- Complaint duplicate checking using text similarity, keyword overlap, category matching and GPS proximity
- Complaint status and department updates
- Map marker and statistics endpoints
- Volunteer directory and community assistance requests
- Voice assistant endpoint and browser-based interface
- MongoDB persistence with an in-memory fallback when MongoDB is unavailable

## Tech Stack

- Backend: Node.js, Express.js
- Database: MongoDB, Mongoose
- Frontend: HTML, CSS, JavaScript
- Other: CORS, dotenv, JSON Web Tokens, bcrypt

## Prerequisites

- Node.js and npm
- MongoDB (optional; the application includes an in-memory fallback)

## Setup

1. Clone this repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and update the values if needed.
4. Start the application:

   ```bash
   npm start
   ```

5. Open `http://localhost:3000` in your browser.

For development with automatic restarts:

```bash
npm run dev
```

## Environment Variables

See `.env.example` for the supported configuration keys. Do not commit your real `.env` file, API keys, database credentials or other secrets.

## Notes

This repository contains the application source code. Demo data and standalone in-memory mode are intended for local demonstration and development; configure and review authentication, authorization and production security before deploying publicly.
