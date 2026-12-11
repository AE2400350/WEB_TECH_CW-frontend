document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value; // never trim passwords

  const usernameErr = document.getElementById("loginUsernameErr");
  const passErr = document.getElementById("loginPassErr");
  let valid = true;

  if (!username) {
    usernameErr.innerText = "Username is required";
    valid = false;
  } else usernameErr.innerText = "";

  if (!password) {
    passErr.innerText = "Password is required";
    valid = false;
  } else passErr.innerText = "";

  if (!valid) return;

  try {
    const tabId = crypto.randomUUID();
    const res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Library-Tab": tabId },
      credentials: "include",
      body: JSON.stringify({ username, password })
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      sessionStorage.setItem(TAB_SESSION_KEY, tabId);
      window.location.href = "home.html";
    } else {
      passErr.innerText = data.message || "Login failed";
    }
  } catch (err) {
    console.error(err);
    passErr.innerText = "Could not connect to server. Is the backend running?";
  }
});
