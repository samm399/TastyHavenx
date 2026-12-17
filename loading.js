// TASTY HAVEN LOADING SYSTEM

document.body.insertAdjacentHTML("beforeend", `
    <div id="thLoading">
        <div class="loading-spinner"></div>
        <p id="thLoadingText">Please wait...</p>
    </div>
`);

window.showLoading = function(message = "Please wait...") {
    document.getElementById("thLoadingText").textContent = message;
    document.getElementById("thLoading").classList.add("active");
};

window.hideLoading = function() {
    document.getElementById("thLoading").classList.remove("active");
};