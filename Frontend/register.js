document.getElementById("registerForm").addEventListener("submit", async function (event) {

    event.preventDefault();

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const message = document.getElementById("registerMessage");

    message.textContent = "Creating account...";
    message.className = "mt-3 text-center text-primary";


    try {

        const data = await apiRequest("/auth/register", {

            method: "POST",

            body: JSON.stringify({
                name: name,
                email: email,
                password: password
            })

        });


        message.textContent =
            "Registration successful! Redirecting to login...";

        message.className =
            "mt-3 text-center text-success";


        setTimeout(() => {

            window.location.href = "login.html";

        }, 1000);


    } catch (error) {

        console.error("REGISTER ERROR:", error);

        message.textContent =
            error.message || "Registration failed";

        message.className =
            "mt-3 text-center text-danger";

    }

});