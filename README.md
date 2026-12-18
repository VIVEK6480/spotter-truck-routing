# Spotter — Weather-Aware Truck Routing

Full-stack **React + TypeScript + MapLibre GL + Django REST Framework** web application that helps truck drivers select the safest route based on **ETA-aware weather forecasts**, **load weight**, and **travel time**.

## Live Demo
- **Frontend (Vercel):** https://spotter-truck-routing-zeta.vercel.app
- **Backend API (Render):** https://spotter-truck-routing-api-am2g.onrender.com
- **Loom Walkthrough:** [https://www.loom.com/share/b3b514164b854a63aca182fe4b7270f9](https://www.loom.com/share/b3b514164b854a63aca182fe4b7270f9)

## Features
- **3 Route Options:** Fetches driving alternatives from OSRM with perpendicular corridor detour fallbacks when fewer than 3 native routes exist.
- **ETA-Aware Weather Sampling:** Drops checkpoints every **10, 25, or 50 miles** via Haversine interpolation and fetches hourly forecasts matching the truck's **estimated arrival hour** at each checkpoint.
- **Weather & Load Risk Engine:** Evaluates wind, rain, and snow thresholds plus load-weight overrides (`>=55 mph` -> No Travel for any load; `45-54 mph + >30,000 lb` -> No Travel; `35-44 mph + >40,000 lb` -> Severe).
- **Route Recommendation:** Ranks routes by fewest No Travel miles -> fewest Severe miles -> fewest High miles -> lowest average risk -> shortest travel time.
- **60 FPS 0-48h Corridor Heatmap:** Precomputes 49 hourly frames via batched Open-Meteo requests (with parallel MET Norway fallback) and swaps MapLibre GL GPU GeoJSON sources client-side.

## Local Setup

### Backend (Django)
~~~bash
cd backend
python -m venv venv
# Windows: .\venv\Scripts\Activate.ps1 | macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python manage.py test
python manage.py runserver 8000
~~~

### Frontend (React + Vite)
~~~bash
cd frontend
npm install
npm run dev
~~~

## API Endpoints
- `GET /api/health/` — Health check
- `GET /api/geocode/?q=<query>` — Place autocomplete (Open-Meteo Geocoding + Nominatim fallback)
- `POST /api/analyze/` — Returns 3 ranked routes, ETA-scored checkpoints, summaries, and 0-48h heatmap frames