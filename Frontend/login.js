document.getElementById("loginForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const message = document.getElementById("loginMessage");

    message.textContent = "Logging in...";
    message.className = "mt-3 text-center text-primary";

    try {
        // Login
        const data = await apiRequest("/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        // IMPORTANT: save token in localStorage
        localStorage.setItem("access_token", data.access_token);

        // Get logged-in user
        const user = await apiRequest("/auth/me");

        const role = (user.role || "").toLowerCase();

        message.textContent = "Login successful!";
        message.className = "mt-3 text-center text-success";

        // Redirect according to role
        setTimeout(() => {
            if (role === "teacher") {
                window.location.href = "teacher-dashboard.html";
            } 
            else if (role === "student") {
                window.location.href = "student-dashboard.html";
            } 
            else if (role === "admin") {
                window.location.href = "teacher-dashboard.html";
            } 
            else {
                throw new Error("Unknown user role.");
            }
        }, 300);

    } catch (error) {
        console.error("LOGIN ERROR:", error);

        message.textContent = error.message || "Login failed";
        message.className = "mt-3 text-center text-danger";
    }
});


// Show / hide password
document.getElementById("togglePassword").addEventListener("click", function () {

    const passwordInput = document.getElementById("password");

    if (passwordInput.type === "password") {
        passwordInput.type = "text";
        this.textContent = "🙈";
    } else {
        passwordInput.type = "password";
        this.textContent = "👁";
    }
});