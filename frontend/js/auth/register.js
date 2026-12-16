const form = document.getElementById("registerForm");

form.addEventListener("submit", async (e) => {

 e.preventDefault();

 const name = document.getElementById("name").value.trim();
 const email = document.getElementById("email").value.trim();
 const password = document.getElementById("password").value.trim();

 try{

  const apiBase = (window.PROCONNECT_CONFIG?.API_BASE_URL ||
    (["localhost", "127.0.0.1"].includes(window.location.hostname)
      ? "http://localhost:5000/api"
      : `${window.location.origin}/api`)).replace(/\/+$/, "");
  const res = await fetch(`${apiBase}/auth/register`,{
   method:"POST",
   headers:{
    "Content-Type":"application/json"
   },
   body:JSON.stringify({name,email,password})
  });

  const data = await res.json();

  if(!res.ok){
   throw new Error(data.message);
  }

  localStorage.setItem("verifyEmail",email);

  window.location.href="/auth/verify-otp.html";

 }catch(err){
  alert(err.message);
 }

});
