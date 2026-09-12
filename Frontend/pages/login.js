document.getElementById("loginForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const message = document.getElementById("loginMessage");

    message.textContent = "Logging in...";

    try {
        const data = await apiRequest("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password })
        });

        localStorage.setItem("access_token", data.access_token);
        sessionStorage.setItem("access_token", data.access_token);

        const user = await apiRequest("/auth/me");
        const role = (user.role || "").toLowerCase();

        message.textContent = "Login successful!";
        message.className = "mt-3 text-center text-success";

        if (role === "teacher") {
            window.location.href = "teacher-dashboard.html";
        } else if (role === "student") {
            window.location.href = "student-dashboard.html";
        } else if (role === "admin") {
            window.location.href = "teacher-dashboard.html";
        } else {
            throw new Error("Unknown user role.");
        }
    } catch (error) {
        console.error(error);
        message.textContent = error.message;
        message.className = "mt-3 text-center text-danger";
    }
});
