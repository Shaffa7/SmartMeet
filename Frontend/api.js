const API_URL = "http://127.0.0.1:8000";

function getAccessToken() {
    return localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
}

async function apiRequest(endpoint, options = {}) {
    const token = getAccessToken();
    const headers = { ...(options.headers || {}) };

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers
    });

    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { detail: text }; }

    if (!response.ok) {
        let detail = data.detail;
        if (Array.isArray(detail)) {
            detail = detail.map(item => item.msg || item.detail || JSON.stringify(item)).join("; ");
        } else if (detail && typeof detail === "object") {
            detail = detail.msg || detail.message || JSON.stringify(detail);
        }
        throw new Error(detail || `Request failed (${response.status})`);
    }

    return data;
}
