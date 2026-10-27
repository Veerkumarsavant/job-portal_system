const API = "http://localhost:5000/api";
<<<<<<< HEAD
window.API = API;
function getToken(){
 return localStorage.getItem("accessToken");
}
function authHeaders(){
 const token = getToken();
=======

window.API = API;

function getToken(){
 return localStorage.getItem("accessToken");
}


function authHeaders(){

 const token = getToken();

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
 return {
  "Content-Type":"application/json",
  "Authorization":`Bearer ${token}`
 };

}
<<<<<<< HEAD
function requireAuth(){
 const token = getToken();
 if(!token){
  window.location.href="/auth/login.html";
 }
}
=======


function requireAuth(){

 const token = getToken();

 if(!token){
  window.location.href="/auth/login.html";
 }

}


>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
window.getToken = getToken;
window.authHeaders = authHeaders;
window.requireAuth = requireAuth;