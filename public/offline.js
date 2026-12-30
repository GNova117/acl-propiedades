// La página «Sin conexión»: reintentar con el botón y recargar sola en cuanto vuelva la señal. Va en archivo aparte porque la
// política de seguridad del sitio no deja correr código escrito dentro del HTML.
document.getElementById("retry").addEventListener("click", () => location.reload());
window.addEventListener("online", () => location.reload());
