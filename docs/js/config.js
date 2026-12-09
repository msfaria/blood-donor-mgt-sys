// Backend URL.
// After deploying the backend on Render, paste your Render URL below (keep "/api" at the end).
const RENDER_API_URL = 'https://blood-donor-api-msf.onrender.com/api';

const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API_BASE_URL = IS_LOCAL ? 'http://localhost:5000/api' : RENDER_API_URL;
