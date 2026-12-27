# AI Chatbot — Full-Stack Multi-Provider Assistant

A modern, full-stack AI chatbot web application powered by **Google Gemini** and **Groq**, built with a **React + Vite + Tailwind CSS** frontend, a **Python Flask** REST API backend, and persistent conversation storage in **MySQL**.

Users can switch between Gemini and Groq inside the same conversation while preserving multi-turn context across messages, manage conversation history from a responsive ChatGPT-style sidebar, and read formatted Markdown and syntax-friendly code blocks with one-click copying.

---

## Key Features

- **Multi-Provider AI Switching**: Toggle seamlessly between **Google Gemini** (`gemini-3.8-flash`) and **Groq** (`openai/gpt-oss-120b`) directly from the chat header—even mid-conversation.
- **Persistent Conversation History**: Stores conversations and messages in MySQL (`conversations` and `messages` tables) with cascading deletes (`ON DELETE CASCADE`).
- **Multi-Turn Context**: Sends prior conversation history from MySQL to the selected AI provider on every `POST /api/chat` request (mapping `assistant` → `model` for Gemini).
- **Modern Responsive UI**: ChatGPT-style dark theme with a collapsible desktop sidebar, mobile slide-over drawer, auto-resizing composer, animated thinking indicator, and starter prompts.
- **Rich Markdown Rendering**: Renders AI responses using `react-markdown` and `remark-gfm` with styled tables, lists, blockquotes, inline code, and fenced code blocks with one-click copy buttons.
- **Automatic Chat Titling & Safe UX**: Creates a new conversation titled from your first message automatically, displays optimistic user messages, restores your draft if a request fails, and asks for inline confirmation before deleting a conversation.
- **Live Backend Health Monitoring**: Sidebar footer displays live Flask/MySQL connectivity and whether Gemini and Groq API keys are configured (boolean status only).
- **Security & Validation**:
  - All API keys stay strictly in `backend/.env`—never exposed in API responses, logs, or frontend code.
  - Strict input validation, parameterized SQL queries, atomic dual-message transactions, and safe JSON error handling without leaking tracebacks or credentials.

---

## Technologies Used

### Frontend
- **React 19** — UI library and state management
- **Vite 6** — Fast dev server and production bundler
- **Tailwind CSS v4** (`@tailwindcss/vite`) — Utility-first responsive styling
- **lucide-react** — Crisp UI icons
- **react-markdown** & **remark-gfm** — Markdown and GitHub-Flavored Markdown rendering

### Backend
- **Python 3** — Server-side language
- **Flask 3** — REST API framework
- **Flask-CORS** — Cross-Origin Resource Sharing configuration for `/api/*`
- **PyMySQL** — MySQL database driver (`DictCursor`, `utf8mb4`)
- **python-dotenv** — Environment variable loading from `backend/.env`

### Database & AI Providers
- **MySQL / MariaDB** (e.g., XAMPP) — Relational persistence (`ai_chatbot_db`)
- **Google Gemini API** (`google-genai` SDK)
- **Groq API** (`groq` SDK)

---

## How It Works (Architecture)

```mermaid
flowchart LR
    User["User Browser"] --> FE["React + Vite Frontend\n(localhost:5173)"]
    FE -- "REST JSON /api/*" --> BE["Flask Backend\n(127.0.0.1:5000)"]
    BE -- "PyMySQL" --> DB[("MySQL\nai_chatbot_db")]
    BE -- "google-genai SDK" --> Gemini["Google Gemini API"]
    BE -- "groq SDK" --> Groq["Groq API"]
```

1. **Request Flow**: The React frontend communicates only with the Flask backend at `http://127.0.0.1:5000` (via `frontend/src/api.js`). No AI keys exist on the client.
2. **History Loading**: On load, the frontend calls `GET /api/health` and `GET /api/conversations` to populate the sidebar and live status footer. Selecting a conversation calls `GET /api/conversations/<id>/messages`.
3. **Sending a Message**:
   - If starting a new chat, the frontend first creates a conversation (`POST /api/conversations`) titled from the user's message.
   - It then sends `{ conversation_id, provider, message }` to `POST /api/chat`.
   - Flask verifies the conversation exists, loads prior turns from MySQL, and calls `generate_ai_reply()` in `backend/ai_service.py` for the chosen provider **before** writing to the database (preventing orphaned user messages if the AI API fails).
   - Once the AI responds, Flask saves both the `user` and `assistant` messages atomically in a single MySQL transaction and returns both saved rows along with the model name.

---

## Project Folder Structure

```text
ai-chatbot/
├── .gitignore
├── README.md
├── backend/
│   ├── .env                  # Local secrets & config (git-ignored)
│   ├── ai_service.py         # Google Gemini & Groq SDK integration
│   ├── app.py                # Flask app, CORS, DB helpers & REST API routes
│   └── requirements.txt      # Python dependencies
└── frontend/
    ├── .env.example          # Example frontend API base URL configuration
    ├── index.html            # HTML entry point
    ├── package.json          # Node dependencies & scripts
    ├── package-lock.json
    ├── vite.config.js        # Vite & Tailwind CSS v4 configuration
    └── src/
        ├── api.js            # Flask REST API client
        ├── App.jsx           # Main layout & chat state orchestration
        ├── index.css         # Tailwind imports, scrollbars & Markdown styles
        ├── main.jsx          # React root entry point
        ├── components/
        │   ├── ChatInput.jsx        # Auto-resizing message input & Send button
        │   ├── EmptyState.jsx       # Welcome screen & starter prompts
        │   ├── MessageBubble.jsx    # User/AI bubbles, Markdown & code copy
        │   ├── ProviderSelector.jsx # Gemini / Groq segmented toggle
        │   ├── Sidebar.jsx          # New Chat, history list, delete & health
        │   └── TypingIndicator.jsx  # Animated thinking indicator
        └── utils/
            └── format.js     # Title, timestamp formatting & provider metadata
```

---

## Database Setup (MySQL)

Make sure MySQL (or MariaDB via XAMPP) is running and contains the `ai_chatbot_db` database with the following tables:

```sql
CREATE DATABASE IF NOT EXISTS ai_chatbot_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_general_ci;

USE ai_chatbot_db;

CREATE TABLE IF NOT EXISTS conversations (
  id INT(11) NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL DEFAULT 'New Chat',
  provider VARCHAR(50) DEFAULT 'gemini',
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP(),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS messages (
  id INT(11) NOT NULL AUTO_INCREMENT,
  conversation_id INT(11) NOT NULL,
  role ENUM('user','assistant') NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP(),
  PRIMARY KEY (id),
  KEY conversation_id (conversation_id),
  CONSTRAINT messages_ibfk_1
    FOREIGN KEY (conversation_id) REFERENCES conversations (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
```

---

## Environment Variables

> **Security Note:** Never commit `backend/.env` or real API keys/passwords to GitHub. `backend/.env` is already excluded by `.gitignore`.

### Backend (`backend/.env`)

Create `backend/.env` with your local database settings and AI API keys (no backend `.env.example` file is included; use the template below):

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password_or_leave_empty
DB_NAME=ai_chatbot_db
DB_PORT=3306

GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here

GEMINI_MODEL=gemini-3.8-flash
GROQ_MODEL=openai/gpt-oss-120b
```

Optional backend variables supported by `backend/app.py`:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `CORS_ORIGINS` | `*` | Comma-separated allowed origins for `/api/*` |
| `FLASK_HOST` | `127.0.0.1` | Host interface for Flask |
| `FLASK_PORT` | `5000` | Port for Flask |
| `FLASK_DEBUG` | `true` | Enables Flask debug mode when `true` |
| `LOG_LEVEL` | `INFO` | Python logging level |

### Frontend (`frontend/.env`)

The frontend includes [`frontend/.env.example`](frontend/.env.example):

```env
# Flask backend base URL (no API keys belong in the frontend)
VITE_API_BASE_URL=http://127.0.0.1:5000
```

If your backend runs at a different URL, copy `frontend/.env.example` to `frontend/.env` and update `VITE_API_BASE_URL`. Otherwise, `frontend/src/api.js` defaults to `http://127.0.0.1:5000`.

---

## Backend Installation & Setup

Open PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Verify your `backend/.env` file is configured and MySQL is running before starting the server.

---

## Frontend Installation & Setup

Open a second PowerShell window:

```powershell
cd frontend
npm install
```

To verify a production build:

```powershell
npm run build
```

---

## Running the Complete Application

1. **Start MySQL** (for example, start the MySQL service in the XAMPP Control Panel).
2. **Start the Flask Backend** (PowerShell terminal 1):
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe app.py
   ```
   The API will run at `http://127.0.0.1:5000`. You can verify connectivity at `http://127.0.0.1:5000/api/health`.
3. **Start the React Frontend** (PowerShell terminal 2):
   ```powershell
   cd frontend
   npm run dev
   ```
4. **Open the App**: Visit the local URL printed by Vite (typically `http://localhost:5173`).

> To preview the built production bundle locally instead of the dev server, run `npm run preview` inside `frontend/`.

---

## API Endpoints

All endpoints live under `/api` and return JSON responses (including `{ "error": "..." }` on error).

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Checks MySQL connectivity (`SELECT 1`) and returns boolean-only provider key availability (`providers_configured`). Returns `503` if MySQL is disconnected. |
| `POST` | `/api/conversations` | Creates a new conversation. Accepts optional JSON `{ "title": "...", "provider": "gemini" \| "groq" }` (defaults: `"New Chat"`, `"gemini"`). Returns `201`. |
| `GET` | `/api/conversations` | Lists all conversations ordered newest first, including `message_count` for each conversation. |
| `GET` | `/api/conversations/<id>/messages` | Validates `<id>`, checks the conversation exists (`404` if missing), and returns conversation metadata plus messages ordered chronologically. |
| `DELETE` | `/api/conversations/<id>` | Deletes a conversation and its associated messages via `ON DELETE CASCADE`. Returns `404` if not found. |
| `POST` | `/api/chat` | Sends a user message to the selected AI provider with full conversation history, saves both `user` and `assistant` messages atomically, and returns `{ conversation_id, provider, model, reply, user_message, assistant_message }`. |

### Example `POST /api/chat` Request

```json
{
  "conversation_id": 1,
  "provider": "gemini",
  "message": "Explain Flask in two sentences."
}
```

- `conversation_id` *(required)* — positive 32-bit integer
- `message` *(required)* — non-empty string (max `10,000` characters)
- `provider` *(optional)* — `"gemini"` or `"groq"` (falls back to the conversation's stored provider if omitted)

---

## Future Improvements

- **Streaming Responses**: Stream tokens from Gemini and Groq via Server-Sent Events (SSE) for faster perceived replies.
- **User Authentication**: Add user accounts (login/signup with hashed passwords and JWT/sessions) so conversations are scoped per user.
- **Rename & Search Conversations**: Allow editing conversation titles and filtering past chats from the sidebar.
- **Stop / Regenerate Controls**: Add a stop button during generation and regenerate/edit actions for messages.
- **Model Selector & System Prompts**: Let users choose among available Gemini/Groq models or customize assistant instructions per chat.
- **Automated Tests**: Add pytest tests for backend routes and Vitest/React Testing Library tests for frontend components.
- **Docker Compose Setup**: Package Flask, MySQL, and the built React frontend for single-command deployment.
