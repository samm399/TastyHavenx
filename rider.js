import { auth, db } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    setPersistence,
    browserLocalPersistence,
    browserSessionPersistence,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    doc,
    setDoc,
    getDoc,
    updateDoc,
    collection,
    query,
    where,
    onSnapshot,
    serverTimestamp,
    runTransaction,
    writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const message = document.getElementById("riderMessage");

// ======================================
// TASTY HAVEN RIDER DELIVERY MAP
// NEW GOOGLE ROUTES API
// ======================================

let riderDeliveryMap = null;
let riderRoutePolylines = [];
let riderRouteMarkers = [];

const restaurantLocation = {
    lat: 6.589776,
    lng: 3.278504
};

window.loadRiderMap = function () {

    const mapElement = document.getElementById("riderDeliveryMap");

    if (!mapElement || !window.riderGoogleMapReady) return;

    if (!riderDeliveryMap) {

        riderDeliveryMap = new google.maps.Map(mapElement, {
            center: restaurantLocation,
            zoom: 13,
            mapId: "DEMO_MAP_ID",
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: true
        });
    }
};


// DISPLAY DELIVERY ROUTE

async function showRiderDeliveryRoute(latitude, longitude) {

    const message = document.getElementById("riderMapMessage");

    try {

        if (!window.riderGoogleMapReady) {
            throw new Error("Google Maps is still loading.");
        }

        window.loadRiderMap();

        const destination = {
            lat: Number(latitude),
            lng: Number(longitude)
        };

        if (
            !Number.isFinite(destination.lat) ||
            !Number.isFinite(destination.lng)
        ) {
            throw new Error("Invalid delivery coordinates.");
        }

        message.textContent = "Calculating delivery route...";

        // LOAD NEW ROUTES LIBRARY
        const { Route } =
            await google.maps.importLibrary("routes");

        // REMOVE PREVIOUS ROUTE
        riderRoutePolylines.forEach(line => line.setMap(null));
        riderRoutePolylines = [];

        riderRouteMarkers.forEach(marker => marker.map = null);
        riderRouteMarkers = [];

        // CALCULATE ROUTE
        const { routes } = await Route.computeRoutes({

            origin: restaurantLocation,

            destination: destination,

            travelMode: "DRIVING",

            fields: ["path", "legs"]
        });

        if (!routes || routes.length === 0) {
            throw new Error("No driving route was found.");
        }

        const route = routes[0];

        // DRAW ROUTE ON MAP
        riderRoutePolylines = route.createPolylines();

        riderRoutePolylines.forEach(line => {
            line.setMap(riderDeliveryMap);
        });

        // ADD START AND DESTINATION MARKERS
        riderRouteMarkers =
            await route.createWaypointAdvancedMarkers({
                map: riderDeliveryMap
            });

        riderRouteMarkers.forEach(marker => {
            marker.map = riderDeliveryMap;
        });

        // FIT MAP AROUND ROUTE
        const bounds = new google.maps.LatLngBounds();

        route.path.forEach(point => {
            bounds.extend(point);
        });

        riderDeliveryMap.fitBounds(bounds);

        message.textContent =
            "Delivery route successfully displayed!";

    } catch (error) {

        console.error("RIDER ROUTE ERROR:", error);

        message.textContent =
            "Could not calculate route: " + error.message;
    }
}


// ==================================================
// HELPER: GET THE DATE IN LAGOS (YYYY-MM-DD)
// ==================================================

function getLagosDate(value = new Date()) {
    if (!value) return "";

    let date;

    if (typeof value.toDate === "function") {
        date = value.toDate();
    } else if (value instanceof Date) {
        date = value;
    } else {
        date = new Date(value);
    }

    if (Number.isNaN(date.getTime())) return "";

    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);

    const year = parts.find(part => part.type === "year").value;
    const month = parts.find(part => part.type === "month").value;
    const day = parts.find(part => part.type === "day").value;

    return `${year}-${month}-${day}`;
}


// ==================================================
// RIDER REGISTRATION AND LOGIN PAGE
// ==================================================

if (document.getElementById("riderRegisterForm")) {
    const registerSection = document.getElementById("registerSection");
    const loginSection = document.getElementById("loginSection");

    const showLogin = document.getElementById("showLogin");
    const bottomShowLogin = document.getElementById("bottomShowLogin");
    const showRegister = document.getElementById("showRegister");

    if (showLogin) {
        showLogin.addEventListener("click", event => {
            event.preventDefault();
            registerSection.style.display = "none";
            loginSection.style.display = "block";
            if (message) message.textContent = "";
        });
    }

    if (bottomShowLogin) {
        bottomShowLogin.addEventListener("click", event => {
            event.preventDefault();
            registerSection.style.display = "none";
            loginSection.style.display = "block";
            if (message) message.textContent = "";
        });
    }

    if (showRegister) {
        showRegister.addEventListener("click", event => {
            event.preventDefault();
            loginSection.style.display = "none";
            registerSection.style.display = "block";
            if (message) message.textContent = "";
        });
    }

    // RIDER REGISTRATION
    document.getElementById("riderRegisterForm").addEventListener("submit", async event => {
        event.preventDefault();

        const form = event.target;

        const name = document.getElementById("riderName").value.trim();
        const email = document.getElementById("riderEmail").value.trim().toLowerCase();
        const phone = document.getElementById("riderPhone").value.trim();
        const password = document.getElementById("riderPassword").value;
        const address = document.getElementById("riderAddress").value.trim();
        const bikeNumber = document.getElementById("bikeNumber").value.trim();
        const vehicleType = document.getElementById("riderVehicleType").value;

        const accountName = document.getElementById("riderAccountName").value.trim();
        const accountNumber = document.getElementById("riderAccountNumber").value.trim();
        const bankName = document.getElementById("riderBank").value;

        if (!email.endsWith("@gmail.com")) {
            message.textContent = "Please use a Gmail address.";
            return;
        }

        if (!vehicleType) {
            message.textContent = "Please select your vehicle type.";
            return;
        }

        if (vehicleType === "Motorcycle" && !bikeNumber) {
            message.textContent = "Please enter your motorcycle registration number.";
            return;
        }

        if (!/^\d{10}$/.test(accountNumber)) {
            message.textContent = "Please enter a valid 10-digit bank account number.";
            return;
        }

        if (password.length < 6) {
            message.textContent = "Your password must contain at least 6 characters.";
            return;
        }

        try {
            message.textContent = "Submitting your application...";

            const result = await createUserWithEmailAndPassword(
                auth,
                email,
                password
            );

            await setDoc(doc(db, "riders", result.user.uid), {
                name,
                email,
                phone,
                address,
                vehicleType,
                bikeNumber,
                accountName,
                accountNumber,
                bankName,
                status: "pending",
                createdAt: serverTimestamp()
            });

            await signOut(auth);
            form.reset();

            message.textContent =
                "Application submitted successfully! Please wait for admin approval before logging in.";

        } catch (error) {
            message.textContent = "Registration failed: " + error.message;
        }
    });

    // RIDER FORGOT PASSWORD
    const forgotPasswordButton = document.getElementById("riderForgotPassword");

    if (forgotPasswordButton) {
        forgotPasswordButton.addEventListener("click", async event => {
            event.preventDefault();

            const email = document.getElementById("loginEmail").value.trim().toLowerCase();

            if (!email) {
                message.textContent = "Enter your Gmail address first.";
                return;
            }

            try {
                await sendPasswordResetEmail(auth, email);
                message.textContent = "Password reset email sent! Check your Gmail inbox.";
            } catch (error) {
                message.textContent = "Could not send reset email: " + error.message;
            }
        });
    }

    // RIDER LOGIN
    document.getElementById("riderLoginForm").addEventListener("submit", async event => {
        event.preventDefault();

        const email = document.getElementById("loginEmail").value.trim().toLowerCase();
        const password = document.getElementById("loginPassword").value;
        const rememberMe = document.getElementById("riderRememberMe").checked;

        try {
            message.textContent = "Checking your account...";

            await setPersistence(
                auth,
                rememberMe ? browserLocalPersistence : browserSessionPersistence
            );

            const result = await signInWithEmailAndPassword(auth, email, password);

            const riderRef = doc(db, "riders", result.user.uid);
            const riderSnap = await getDoc(riderRef);

            if (!riderSnap.exists()) {
                message.textContent = "Rider account not found.";
                await signOut(auth);
                return;
            }

            if (riderSnap.data().status !== "approved") {
                message.textContent = "Your application is still awaiting admin approval.";
                await signOut(auth);
                return;
            }

            // RIDER SESSION LASTS FIVE HOURS
            const expiresAt = Date.now() + (5 * 60 * 60 * 1000);
            localStorage.setItem("tastyHavenRiderExpiresAt", String(expiresAt));

            window.location.href = "rider-dashboard.html";

        } catch (error) {
            message.textContent = error.message;
        }
    });
}


// ==================================================
// RIDER DASHBOARD
// ==================================================

if (document.getElementById("availableDeliveries")) {
    const dashboardMessage = document.getElementById("dashboardMessage");

    const availableBox = document.getElementById("availableDeliveries");
    const activeBox = document.getElementById("myDeliveries");
    const historyBox = document.getElementById("deliveryHistory");

    let riderExpiryTimer = null;
    let midnightResetTimer = null;

    // RELOAD THE DASHBOARD AT THE NEXT MIDNIGHT IN LAGOS
    function scheduleMidnightReset() {
        clearTimeout(midnightResetTimer);

        const now = new Date();

        const lagosParts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Africa/Lagos",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(now);

        const year = Number(lagosParts.find(part => part.type === "year").value);
        const month = Number(lagosParts.find(part => part.type === "month").value);
        const day = Number(lagosParts.find(part => part.type === "day").value);

        const nextLagosMidnightUtc =
            Date.UTC(year, month - 1, day + 1, 0, 0, 0) - (60 * 60 * 1000);

        const delay = Math.max(1000, nextLagosMidnightUtc - Date.now());

        midnightResetTimer = setTimeout(() => {
            window.location.reload();
        }, delay);
    }

    scheduleMidnightReset();

    // RIDER LOGOUT
    const logoutButton = document.getElementById("riderLogout");

    if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
            try {
                clearTimeout(riderExpiryTimer);
                localStorage.removeItem("tastyHavenRiderExpiresAt");
                await signOut(auth);
                window.location.href = "rider.html";
            } catch (error) {
                dashboardMessage.textContent = "Logout failed: " + error.message;
            }
        });
    }

    onAuthStateChanged(auth, async user => {
        if (!user) {
            window.location.href = "rider.html";
            return;
        }

        // CHECK THE FIVE-HOUR SESSION
        const expiresAt = Number(
            localStorage.getItem("tastyHavenRiderExpiresAt")
        );

        if (!expiresAt || Date.now() >= expiresAt) {
            localStorage.removeItem("tastyHavenRiderExpiresAt");
            await signOut(auth);
            window.location.href = "rider.html";
            return;
        }

        // AUTOMATIC LOGOUT WHEN THE FIVE-HOUR SESSION ENDS
        clearTimeout(riderExpiryTimer);

        riderExpiryTimer = setTimeout(async () => {
            localStorage.removeItem("tastyHavenRiderExpiresAt");
            await signOut(auth);
            window.location.href = "rider.html";
        }, expiresAt - Date.now());

        try {
            const riderRef = doc(db, "riders", user.uid);
            const riderSnap = await getDoc(riderRef);

            if (!riderSnap.exists() || riderSnap.data().status !== "approved") {
                localStorage.removeItem("tastyHavenRiderExpiresAt");
                await signOut(auth);
                window.location.href = "rider.html";
                return;
            }

            document.getElementById("riderName").textContent =
                riderSnap.data().name || "Rider";

            dashboardMessage.textContent = "Loading your deliveries...";

            // ========================================
// AVAILABLE DELIVERIES MARKETPLACE
// ========================================

const availableJobsQuery = query(
    collection(db, "availableDeliveries"),
    where("status", "==", "available")
);

const rejectedJobsKey = "tastyHavenRejectedJobs_" + user.uid;

function getRejectedJobs() {
    try {
        return JSON.parse(localStorage.getItem(rejectedJobsKey) || "[]");
    } catch {
        return [];
    }
}

onSnapshot(
    availableJobsQuery,
    snapshot => {

        availableBox.replaceChildren();

        const rejectedJobs = getRejectedJobs();

       // RIDERS CHOOSE THEIR OWN DELIVERIES

const matchingJobs = snapshot.docs.filter(jobDoc => {
    return !rejectedJobs.includes(jobDoc.id);
});

        document.getElementById("availableCount").textContent =
            matchingJobs.length;

        if (matchingJobs.length === 0) {
            availableBox.textContent =
                "No available deliveries right now.";
            return;
        }

        matchingJobs.forEach(jobDoc => {

            const job = jobDoc.data();

            const card = document.createElement("div");
            card.className = "stat-card";

            const title = document.createElement("h3");
            title.textContent = "Available Order #" + job.orderId;

            const area = document.createElement("p");

area.textContent =
    "Full Delivery Address: " + (job.generalArea || "Address not provided");

            const distance = document.createElement("p");
            distance.textContent =
                "Distance: " + Number(job.deliveryDistanceKm || 0) + " km";

            const fee = document.createElement("p");
            fee.textContent =
                "Delivery Fee: ₦" +
                Number(job.deliveryFee || 0).toLocaleString();

            const earning = document.createElement("p");
            earning.textContent =
                "Your Earnings: ₦" +
                Number(job.riderEarning || 0).toLocaleString();

            const acceptButton = document.createElement("button");
            acceptButton.textContent = "ACCEPT JOB";

            const rejectButton = document.createElement("button");
            rejectButton.textContent = "REJECT";

            acceptButton.addEventListener("click", async () => {

    if (!confirm("Do you want to accept this delivery?")) {
        return;
    }

    acceptButton.disabled = true;
    rejectButton.disabled = true;
    acceptButton.textContent = "CLAIMING...";

    try {

        const batch = writeBatch(db);

        const jobRef = doc(
            db,
            "availableDeliveries",
            jobDoc.id
        );

        const orderRef = doc(
            db,
            "orders",
            job.orderId
        );

        // CLAIM DELIVERY LISTING
        batch.update(jobRef, {
            status: "claimed",
            riderUid: user.uid,
            claimedAt: serverTimestamp()
        });

        // ASSIGN ORDER TO RIDER
        batch.update(orderRef, {
            riderUid: user.uid,
            riderName: riderSnap.data().name
        });

        // SAVE BOTH UPDATES TOGETHER
        await batch.commit();

        alert("Delivery accepted successfully!");

    } catch (error) {

        console.error("JOB CLAIM ERROR:", error);

        alert(
            "Could not accept this delivery: " + error.message
        );

        acceptButton.disabled = false;
        rejectButton.disabled = false;
        acceptButton.textContent = "ACCEPT JOB";

    }

});

            // REJECT DELIVERY
            rejectButton.addEventListener("click", () => {

                const rejected = getRejectedJobs();

                rejected.push(jobDoc.id);

                localStorage.setItem(
                    rejectedJobsKey,
                    JSON.stringify([...new Set(rejected)])
                );

                card.remove();

                document.getElementById("availableCount").textContent =
                    availableBox.querySelectorAll(".stat-card").length;

            });

            // ADD ELEMENTS TO DELIVERY CARD
            card.append(
                title,
                area,
                distance,
                fee,
                earning,
                acceptButton,
                rejectButton
            );

            availableBox.appendChild(card);

        }); // CLOSE matchingJobs.forEach

    },
    error => {

        console.error("AVAILABLE DELIVERIES ERROR:", error);

        availableBox.textContent =
            "Could not load available deliveries: " + error.message;

    }
); // CLOSE availableJobsQuery LISTENER

            // ONLY LOAD ORDERS ASSIGNED TO THIS RIDER
            const riderOrdersQuery = query(
                collection(db, "orders"),
                where("riderUid", "==", user.uid)
            );

            let checkedOutAt = riderSnap.data().checkedOutAt || null;

            // LISTEN FOR ASSIGNED ORDERS
            onSnapshot(
                riderOrdersQuery,
                snapshot => {
                    
                    activeBox.innerHTML = "";
                    historyBox.innerHTML = "";

                    let activeCount = 0;
                    let completedCount = 0;
                    let totalEarnings = 0;

                    let todayDeliveries = 0;
                    let todayEarnings = 0;

                    const todayCustomers = new Set();
                    const today = getLagosDate(new Date());

                    snapshot.forEach(orderDoc => {
                        const order = orderDoc.data();

                        const status = order.status || "Pending";
                        const completed = ["Delivered", "Collected"].includes(status);

                        const card = document.createElement("div");
                        card.className = "stat-card";

                        const heading = document.createElement("h3");
                        heading.textContent = "Order #" + orderDoc.id;

                        const statusText = document.createElement("p");
                        statusText.textContent = "Status: " + status;

                        const totalText = document.createElement("p");
                        totalText.textContent =
                            "Order Total: ₦" + Number(order.total || 0).toLocaleString();

                       // CUSTOMER DETAILS — ONLY VISIBLE TO ASSIGNED RIDER

const customerName = document.createElement("p");
customerName.textContent =
    "Customer: " + (order.customerName || "Not provided");

const customerPhone = document.createElement("p");
customerPhone.textContent =
    "Phone: " + (order.customerPhone || "Not provided");

const addressText = document.createElement("p");
addressText.textContent =
    "Delivery Address: " + (order.customerAddress || "Address not provided");

card.append(
    heading,
    statusText,
    totalText,
    customerName,
    customerPhone,
    addressText
);

// DISPLAY DELIVERY ROUTE ON DASHBOARD MAP

if (
    order.deliveryLatitude != null &&
    order.deliveryLongitude != null
) {
    const showMapButton = document.createElement("button");

    showMapButton.textContent = "VIEW DELIVERY ROUTE";

    showMapButton.addEventListener("click", () => {
        showRiderDeliveryRoute(
            order.deliveryLatitude,
            order.deliveryLongitude
        );

        document.getElementById("riderDeliveryMap")
            .scrollIntoView({ behavior: "smooth", block: "center" });
    });

    card.appendChild(showMapButton);
}

// GOOGLE MAPS NAVIGATION

if (order.deliveryLatitude && order.deliveryLongitude) {

    const mapButton = document.createElement("button");

    mapButton.textContent = "NAVIGATE TO CUSTOMER";

    mapButton.addEventListener("click", () => {

        const destination =
            `${order.deliveryLatitude},${order.deliveryLongitude}`;

        window.open(
            `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`,
            "_blank"
        );

    });

    card.appendChild(mapButton);
}

                        if (completed) {
                            completedCount++;

                            if (status === "Delivered") {
                                totalEarnings += Number(order.riderEarning || 0);

                                const deliveryDate = getLagosDate(order.deliveredAt);

                                if (deliveryDate === today) {
                                    todayDeliveries++;
                                    todayEarnings += Number(order.riderEarning || 0);

                                    if (order.customerUid) {
                                        todayCustomers.add(order.customerUid);
                                    }
                                }
                            }

                            // KEEP DELIVERED ORDERS VISIBLE FOR 15 MINUTES
                            if (status === "Delivered" && order.deliveredAt) {
                                const deliveredTime =
                                    typeof order.deliveredAt.toMillis === "function"
                                        ? order.deliveredAt.toMillis()
                                        : new Date(order.deliveredAt).getTime();

                                const fifteenMinutes = 15 * 60 * 1000;

                                const remainingTime =
                                    fifteenMinutes - (Date.now() - deliveredTime);

                                if (remainingTime > 0) {
                                    historyBox.appendChild(card);

                                    setTimeout(() => {
                                        card.remove();
                                    }, remainingTime);
                                }
                            } else {
                                historyBox.appendChild(card);
                            }

                        } else {
                            activeCount++;

const deliverButton = document.createElement("button");

if (status === "Ready") {

    deliverButton.textContent = "START DELIVERY";

    deliverButton.addEventListener("click", async () => {

        if (!confirm("Are you starting this delivery now?")) {
            return;
        }

        deliverButton.disabled = true;
        deliverButton.textContent = "UPDATING...";

        try {

            await updateDoc(doc(db, "orders", orderDoc.id), {
                status: "On the Way"
            });

            alert("Delivery started successfully!");

        } catch (error) {

            deliverButton.disabled = false;
            deliverButton.textContent = "START DELIVERY";

            alert("Could not start delivery: " + error.message);
        }
    });

} else if (status === "On the Way") {

    deliverButton.textContent = "MARK AS DELIVERED";

    deliverButton.addEventListener("click", async () => {

        if (!confirm("Have you delivered this order?")) {
            return;
        }

        deliverButton.disabled = true;
        deliverButton.textContent = "UPDATING...";

        try {

            await updateDoc(doc(db, "orders", orderDoc.id), {
                status: "Delivered",
                deliveredAt: serverTimestamp()
            });

            alert("Order marked as delivered!");

        } catch (error) {

            deliverButton.disabled = false;
            deliverButton.textContent = "MARK AS DELIVERED";

            alert("Could not update delivery: " + error.message);
        }
    });

}

card.appendChild(deliverButton);
activeBox.appendChild(card);

                        }
                    });

                    // UPDATE MAIN DASHBOARD FIGURES
                    document.getElementById("activeCount").textContent = activeCount;
                    document.getElementById("completedCount").textContent = completedCount;

                    document.getElementById("totalEarnings").textContent =
                        "₦" + totalEarnings.toLocaleString();

                    // UPDATE TODAY'S FIGURES
                    document.getElementById("todayDeliveries").textContent =
                        todayDeliveries;

                    document.getElementById("todayCustomers").textContent =
                        todayCustomers.size;

                    document.getElementById("todayEarnings").textContent =
                        "₦" + todayEarnings.toLocaleString();

                    // ==================================
                    // DAILY CHECKOUT
                    // ==================================

                    const checkoutButton =
                        document.getElementById("checkoutButton");

                    const checkoutStatus =
                        document.getElementById("checkoutStatus");

                    const checkedOutToday =
                        checkedOutAt &&
                        getLagosDate(checkedOutAt) === today;

                    if (checkedOutToday) {
                        checkoutStatus.textContent =
                            "You have checked out for today.";

                        checkoutButton.textContent = "CHECKED OUT FOR TODAY";
                        checkoutButton.disabled = true;

                    } else if (activeCount > 0) {
                        checkoutStatus.textContent =
                            "Complete your assigned deliveries before checking out.";

                        checkoutButton.textContent =
                            "FINISH DELIVERIES BEFORE CHECKOUT";

                        checkoutButton.disabled = true;

                    } else {
                        checkoutStatus.textContent =
                            "You are currently on duty.";

                        checkoutButton.textContent = "CHECK OUT FOR TODAY";
                        checkoutButton.disabled = false;
                    }

                    // ONE CHECKOUT HANDLER
                    checkoutButton.onclick = async () => {
                        if (checkoutButton.disabled) return;

                        if (activeCount > 0) {
                            alert("Please complete all your assigned deliveries first.");
                            return;
                        }

                        if (!confirm("Are you sure you want to check out for today?")) {
                            return;
                        }

                        checkoutButton.disabled = true;
                        checkoutButton.textContent = "CHECKING OUT...";
                        checkoutStatus.textContent = "Saving your checkout...";

                        try {
                            await updateDoc(riderRef, {
                                checkedOutAt: serverTimestamp()
                            });

                            const updatedRiderSnap = await getDoc(riderRef);

                            if (!updatedRiderSnap.exists()) {
                                throw new Error("Rider account could not be found.");
                            }

                            checkedOutAt =
                                updatedRiderSnap.data().checkedOutAt || new Date();

                            checkoutStatus.textContent =
                                "You have checked out for today.";

                            checkoutButton.textContent =
                                "CHECKED OUT FOR TODAY";

                            checkoutButton.disabled = true;

                            alert("You have successfully checked out for today!");

                        } catch (error) {
                            checkoutButton.disabled = false;
                            checkoutButton.textContent = "CHECK OUT FOR TODAY";

                            checkoutStatus.textContent =
                                "Checkout could not be completed. Please try again.";

                            alert("Checkout failed: " + error.message);
                        }
                    };

                    dashboardMessage.textContent = "";
                },
                error => {
                    dashboardMessage.textContent =
                        "Could not load deliveries: " + error.message;
                }
            );

        } catch (error) {
            dashboardMessage.textContent = error.message;
        }
    });
}