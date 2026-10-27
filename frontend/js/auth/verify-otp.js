const API = "/api";

const inputs = document.querySelectorAll(".otp-input");
const verifyBtn = document.getElementById("verifyBtn");
const resendBtn = document.getElementById("resendBtn");
const timerEl = document.getElementById("timer");
const msg = document.getElementById("msg");



const params = new URLSearchParams(window.location.search);
const email = params.get("email");

if (!email) {
<<<<<<< HEAD
    alert("Email missing");
    window.location.href = "/auth/register.html";
} else if (inputs.length === 0) {
    console.error(
        "No OTP inputs found. Add class='otp-input' to your OTP input elements in verify-otp.html."
    );
} else {
    inputs[0].focus();
}

=======
  alert("Email missing");
  window.location.href = "/auth/register.html";
}

/* ================= AUTO FOCUS ================= */

inputs[0].focus();

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
inputs.forEach((input, index) => {

  input.addEventListener("input", (e) => {

    if (e.target.value && index < inputs.length - 1) {
      inputs[index + 1].focus();
    }

  });

  input.addEventListener("keydown", (e) => {

    if (e.key === "Backspace" && !input.value && index > 0) {
      inputs[index - 1].focus();
    }

  });

});


inputs[0].addEventListener("paste", (e) => {

  const paste = e.clipboardData.getData("text").trim();

  if (paste.length === 6) {
    inputs.forEach((input, i) => {
      input.value = paste[i];
    });
  }

});


function getOTP() {
  return Array.from(inputs).map(i => i.value).join("");
}


verifyBtn.addEventListener("click", async () => {

  const otp = getOTP();

  if (otp.length !== 6) {
    msg.className = "error";
    msg.innerText = "Enter complete OTP";
    return;
  }

  verifyBtn.innerText = "Verifying...";
  verifyBtn.disabled = true;

  try {

    const res = await fetch(`${API}/auth/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp })
    });

    const data = await res.json();

    if (!res.ok) throw new Error(data.message);

    msg.className = "success";
    msg.innerText = "Verified successfully";

    setTimeout(() => {
      window.location.href = "/auth/login.html";
    }, 1200);

  } catch (err) {

    msg.className = "error";
    msg.innerText = err.message;

  } finally {
    verifyBtn.innerText = "Verify";
    verifyBtn.disabled = false;
  }

});


let timeLeft = 30;
<<<<<<< HEAD
let timer;

function startResendTimer() {
clearInterval(timer);
resendBtn.disabled = true;
timerEl.innerText = `Resend in ${timeLeft}s`;

timer = setInterval(() => {
    timeLeft--;

    timerEl.innerText = `Resend in ${timeLeft}s`;

    if (timeLeft <= 0) {
        clearInterval(timer);
        resendBtn.disabled = false;
        timerEl.innerText = "You can resend OTP";
    }
}, 1000);

}

startResendTimer();

resendBtn.addEventListener("click", async () => {
resendBtn.disabled = true;
timerEl.innerText = "Sending...";


try {
    const res = await fetch(`${API}/auth/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
=======

const timer = setInterval(() => {

  timeLeft--;

  timerEl.innerText = `Resend in ${timeLeft}s`;

  if (timeLeft <= 0) {
    clearInterval(timer);
    resendBtn.disabled = false;
    timerEl.innerText = "You can resend OTP";
  }

}, 1000);


resendBtn.addEventListener("click", async () => {

  resendBtn.disabled = true;
  timerEl.innerText = "Sending...";

  try {

    const res = await fetch(`${API}/auth/resend-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    });

    const data = await res.json();

<<<<<<< HEAD
    if (!res.ok) {
        throw new Error(data.message || "Failed to resend OTP");
    }

    msg.className = "success";
    msg.innerText = "New OTP sent successfully";

    timeLeft = 30;
    startResendTimer();

} catch (err) {
    msg.className = "error";
    msg.innerText = err.message;
    resendBtn.disabled = false;
    timerEl.innerText = "You can try resending OTP";
}

=======
    if (!res.ok) throw new Error(data.message);

    msg.className = "success";
    msg.innerText = "New OTP sent";

    /* RESET TIMER */
    timeLeft = 30;

  } catch (err) {

    msg.className = "error";
    msg.innerText = err.message;

  }
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2

});



<<<<<<< HEAD
=======

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
/*================================================*/



/*const form = document.getElementById("otpForm");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const otp = document.getElementById("otp").value;

  const res = await fetch("/api/auth/verify-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ otp })
  });

  const data = await res.json();

  if (res.ok) {
    window.location.href = "/auth/reset-password.html";
  } else {
    document.getElementById("message").innerText = data.message;
  }
});*/