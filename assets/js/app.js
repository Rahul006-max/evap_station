const app = {
    // Configuration
    MAX_STEPS: 7,
    RATES: { solar: 6, grid: 8 }, // INR
    BATTERY_CAPACITY_KWH: 60, // Fixed vehicle model
    INITIAL_SOC: 30, // %

    // State
    stepIndex: 0,
    solarAvail: 0,
    gridAvail: 120,
    selectedSource: null,
    chargingMode: 'full', // 'full' or 'time'
    selectedDurationMins: 0,
    currentSOC: 0,
    selectedPayment: null,
    isCharging: false,
    viewHistory: [], // Track navigation history

    // Simulation Vars
    sessionStart: null,
    timerInterval: null,
    currentPowerOutput: 0,
    energyDelivered: 0,
    costAccrued: 0,
    initialSessionSOC: 0,

    init: function () {
        this.currentSOC = this.INITIAL_SOC;
        this.initialSessionSOC = this.INITIAL_SOC;
        this.updateProgressBar(0);
        this.setMode('full'); // Force default mode state
        this.setupEventListeners();
    },

    setupEventListeners: function () {
        // Navigation Buttons
        document.getElementById('btn-back').addEventListener('click', () => this.goBack());
        document.getElementById('btn-start-session').addEventListener('click', () => this.goToConnection());
        document.getElementById('btn-proceed-selection').addEventListener('click', () => this.goToSelection());
        document.getElementById('btn-to-mode').addEventListener('click', () => this.goToModeSelection());
        document.getElementById('btn-to-payment').addEventListener('click', () => this.goToPayment());
        document.getElementById('btn-confirm-pay').addEventListener('click', () => this.processPayment());
        document.getElementById('btn-stop-charging').addEventListener('click', () => this.stopCharging());
        document.getElementById('btn-end-session').addEventListener('click', () => this.resetApp());

        // Selection Cards
        document.getElementById('opt-solar').addEventListener('click', () => this.selectSource('solar'));
        document.getElementById('opt-grid').addEventListener('click', () => this.selectSource('grid'));

        // Mode Cards
        document.getElementById('mode-full').addEventListener('click', () => this.setMode('full'));
        document.getElementById('mode-time').addEventListener('click', () => this.setMode('time'));

        // Payment Options
        document.querySelectorAll('.pay-opt').forEach(el => {
            el.addEventListener('click', (e) => {
                const method = e.currentTarget.getAttribute('data-method');
                this.selectPayment(method, e.currentTarget);
            });
        });

        document.getElementById('time-slider').addEventListener('input', (e) => {
            let power = (this.selectedSource === 'solar') ? (this.solarAvail + 10) : 50;
            this.calculateTimeEstimate(e.target.value, power, this.BATTERY_CAPACITY_KWH, null);
        });

        // Keyboard Support for A11y
        document.querySelectorAll('[role="button"]').forEach(el => {
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    el.click();
                }
            });
        });
    },

    // --- NAVIGATION ---
    updateProgressBar: function (step) {
        const pct = (step / (this.MAX_STEPS - 1)) * 100;
        document.getElementById('global-progress').style.width = `${pct}%`;
    },

    switchView: function (id) {
        // Manage History
        const currentView = document.querySelector('.view-section.active');
        if (currentView && currentView.id !== id) {
            this.viewHistory.push(currentView.id);
        }

        document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(id);
        target.classList.add('active');
        const animEl = target.querySelector('.anim-enter');
        if (animEl) {
            animEl.style.animation = 'none';
            animEl.offsetHeight;
            animEl.style.animation = null;
        }
        this.updateBackButton(id);
    },

    updateBackButton: function (viewId) {
        const backBtn = document.getElementById('btn-back');
        if (viewId === 'view-welcome' || viewId === 'view-completion' || viewId === 'view-charging') {
            backBtn.style.display = 'none';
        } else {
            backBtn.style.display = 'block';
        }
    },

    goBack: function () {
        // Special Confirmation for Payment Screen
        if (document.getElementById('view-payment').classList.contains('active')) {
            if (!confirm("Cancel payment and go back?")) {
                return;
            }
        }

        if (this.viewHistory.length > 0) {
            const prevView = this.viewHistory.pop();
            this.stepIndex = Math.max(0, this.stepIndex - 1);
            this.updateProgressBar(this.stepIndex);

            // Direct DOM switch without pushing to history again
            document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
            document.getElementById(prevView).classList.add('active');
            this.updateBackButton(prevView);
        } else {
            this.resetApp();
        }
    },

    // --- CONNECTION & POWER ---
    goToConnection: function () {
        this.stepIndex = 1; this.updateProgressBar(1); this.switchView('view-connection'); this.runConnectionSequence();
    },
    runConnectionSequence: function () {
        const steps = [
            { dot: 1, text: "Park vehicle correctly", status: "Aligning sensors...", icon: "🚗", time: 1500 },
            { dot: 2, text: "Open charging port", status: "Scanning port...", icon: "🔌", time: 1500 },
            { dot: 3, text: "Connect charger cable", status: "Waiting for connection...", icon: "🔋", time: 2000 },
            { dot: 3, text: "Vehicle detected", status: "Charging cable secured", icon: "✅", time: 1000, final: true }
        ];
        let i = 0;
        const runStep = () => {
            if (i >= steps.length) { this.goToPowerStatus(); return; }
            const s = steps[i];
            document.querySelectorAll('.step-dot').forEach(d => {
                const idx = parseInt(d.id.split('-')[2]);
                if (idx < s.dot) d.className = 'step-dot completed';
                if (idx === s.dot) d.className = 'step-dot active';
            });
            document.getElementById('connection-instruction').innerText = s.text;
            document.getElementById('connection-status').innerText = s.status;
            document.getElementById('connection-animation-area').innerHTML = `<div style="font-size: 4rem;">${s.icon}</div>`;
            i++; setTimeout(runStep, s.time);
        }; runStep();
    },
    goToPowerStatus: function () {
        this.stepIndex = 2; this.updateProgressBar(2); this.switchView('view-power-status'); this.simulatePowerFluctuations();
    },
    simulatePowerFluctuations: function () {
        this.solarAvail = Math.floor(Math.random() * 30) + 20;
        const update = () => {
            const change = (Math.random() * 4) - 2;
            this.solarAvail = Math.max(0, Math.min(60, this.solarAvail + change));
            document.getElementById('status-solar-val').innerText = this.solarAvail.toFixed(1) + " kW";
            document.getElementById('status-solar-bar').style.width = (this.solarAvail / 150 * 100) + "%";
            document.getElementById('status-grid-val').innerText = "120 kW";
            document.getElementById('status-grid-bar').style.width = "80%";
        };
        update(); this.powerInterval = setInterval(update, 1000);
    },

    // --- SOURCE SELECTION ---
    goToSelection: function () {
        clearInterval(this.powerInterval);
        this.stepIndex = 3; this.updateProgressBar(3); this.switchView('view-selection');
        const solarEl = document.getElementById('opt-solar');
        document.getElementById('select-solar-kw').innerText = this.solarAvail.toFixed(1);
        if (this.solarAvail < 5) {
            solarEl.classList.add('disabled');
            solarEl.querySelector('h3').innerText = "Solar Power (Low)";
        } else {
            solarEl.classList.remove('disabled');
            solarEl.querySelector('h3').innerText = "Solar Power";
        }
    },
    selectSource: function (source) {
        if (source === 'solar' && this.solarAvail < 5) return;
        this.selectedSource = source;
        document.getElementById('opt-solar').classList.toggle('selected', source === 'solar');
        document.getElementById('opt-grid').classList.toggle('selected', source === 'grid');
        document.getElementById('btn-to-mode').disabled = false;
    },

    // --- MODE SELECTION ---
    goToModeSelection: function () {
        this.stepIndex = 4; this.updateProgressBar(4); this.switchView('view-mode');
        this.updateModeCalculations();
    },
    setMode: function (mode) {
        this.chargingMode = mode;
        const timeControl = document.getElementById('time-control');
        const fullCard = document.getElementById('mode-full');
        const timeCard = document.getElementById('mode-time');

        if (mode === 'full') {
            fullCard.classList.add('selected'); timeCard.classList.remove('selected');
            timeControl.classList.remove('visible');
        } else {
            fullCard.classList.remove('selected'); timeCard.classList.add('selected');
            timeControl.classList.add('visible');
            this.updateModeCalculations();
        }
    },
    updateModeCalculations: function () {
        const capacity = this.BATTERY_CAPACITY_KWH;
        const soc = this.currentSOC;
        const currentEnergy = capacity * (soc / 100);
        const remainingEnergy = capacity - currentEnergy;
        let avgPower = 0;
        if (this.selectedSource === 'solar') avgPower = this.solarAvail + 10;
        else avgPower = 50;

        const hoursToFull = remainingEnergy / avgPower;
        const minutesToFull = Math.ceil(hoursToFull * 60);
        const hFull = Math.floor(minutesToFull / 60);
        const mFull = minutesToFull % 60;
        let timeStr = `${mFull} min`;
        if (hFull > 0) timeStr = `${hFull}h ${mFull}m`;
        document.getElementById('est-time-full').innerText = timeStr;

        const slider = document.getElementById('time-slider');
        // Inverse Logic: Slider decides "Time to Full", which implies current SOC.
        // We set a fixed range for slider (e.g., 10 min to 3 hours)
        slider.min = 10;
        slider.max = 180; // 3 hours max

        document.getElementById('slider-max-display').innerText = `3h 0m`;

        // Trigger calculation with current slider value
        this.calculateTimeEstimate(slider.value, avgPower, capacity, null);
    },
    calculateTimeEstimate: function (mins, power, capacity, _ignored) {
        // Mode 'time': The user selects "I want to charge for X mins to reach Full"
        // So EnergyToAdd = Power * Time
        // And StartSOC = 100 - (EnergyToAdd / Capacity)

        const energyAdded = power * (mins / 60);
        let calculatedStartSOC = 100 - ((energyAdded / capacity) * 100);

        // Clamp SOC between 10% and 90% for realism
        calculatedStartSOC = Math.max(10, Math.min(90, calculatedStartSOC));

        // Update State
        this.currentSOC = calculatedStartSOC;
        this.selectedDurationMins = mins;

        // UI Updates
        document.getElementById('slider-val-display').innerText = this.formatTime(mins);
        document.getElementById('mode-soc-display').innerText = Math.floor(calculatedStartSOC) + "%";

        // For "Charge for Time", the final SOC is always ~100% because that's the goal of this simulation mode
        document.getElementById('est-energy-time').innerText = `${energyAdded.toFixed(2)} kWh`;
        document.getElementById('est-soc-time').innerText = "100%";
    },

    formatTime: function (mins) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        if (h > 0) return `${h}h ${m}m`;
        return `${mins} min`;
    },

    // --- PAYMENT ---
    goToPayment: function () {
        this.stepIndex = 5; this.updateProgressBar(5); this.switchView('view-payment');
        document.getElementById('payment-loading').style.display = 'none';
        document.getElementById('payment-content').style.display = 'block';

        let estEnergy = 0;
        if (this.chargingMode === 'full') {
            estEnergy = this.BATTERY_CAPACITY_KWH - (this.BATTERY_CAPACITY_KWH * (this.currentSOC / 100));
        } else {
            let power = (this.selectedSource === 'solar') ? (this.solarAvail + 10) : 50;
            estEnergy = power * (this.selectedDurationMins / 60);
        }

        const rate = this.RATES[this.selectedSource];
        const total = estEnergy * rate;

        document.getElementById('pay-rate').innerText = `₹${rate}.00`;
        document.getElementById('pay-total-cost').innerText = `₹${total.toFixed(2)}`;
        this.estimatedTotal = total;
    },
    selectPayment: function (method, el) {
        this.selectedPayment = method;
        document.querySelectorAll('.pay-opt').forEach(o => o.classList.remove('selected'));
        el.classList.add('selected');
        document.getElementById('btn-confirm-pay').disabled = false;
    },
    processPayment: function () {
        document.getElementById('payment-content').style.display = 'none';
        document.getElementById('payment-loading').style.display = 'flex';
        setTimeout(() => { this.startCharging(); }, 2000);
    },

    // --- CHARGING ---
    startCharging: function () {
        this.stepIndex = 6; this.updateProgressBar(6); this.switchView('view-charging');
        this.sessionStart = new Date();
        this.isCharging = true;
        this.energyDelivered = 0;
        this.initialSessionSOC = this.currentSOC;

        if (this.selectedSource === 'solar') this.currentPowerOutput = this.solarAvail + 10;
        else this.currentPowerOutput = 50;

        if (this.chargingMode === 'full') {
            document.getElementById('charge-target-text').innerText = "100% (Full)";
        } else {
            const h = Math.floor(this.selectedDurationMins / 60);
            const m = this.selectedDurationMins % 60;
            document.getElementById('charge-target-text').innerText = `${h}h ${m}m`;
        }

        this.timerInterval = setInterval(() => this.tick(), 1000);
        this.tick();
    },

    tick: function () {
        if (!this.isCharging) return;

        const now = new Date();
        const elapsedSeconds = Math.floor((now - this.sessionStart) / 1000);

        const energyTick = this.currentPowerOutput / 3600;
        this.energyDelivered += energyTick;

        const socGain = (energyTick / this.BATTERY_CAPACITY_KWH) * 100;
        this.currentSOC += socGain;

        this.currentPowerOutput += (Math.random() - 0.5);

        const displaySOC = Math.min(100, this.currentSOC);
        document.getElementById('charge-soc').innerText = Math.floor(displaySOC);
        document.getElementById('charge-kw').innerText = this.currentPowerOutput.toFixed(1);
        document.getElementById('charge-kwh').innerText = this.energyDelivered.toFixed(2);

        document.getElementById('charge-progress-bar').style.width = `${Math.min(100, displaySOC)}%`;

        if (this.chargingMode === 'full') {
            if (this.currentSOC >= 100) {
                this.stopCharging();
                return;
            }
            const energyNeeded = (this.BATTERY_CAPACITY_KWH * (100 - this.currentSOC) / 100);
            const secondsRemaining = (energyNeeded / this.currentPowerOutput) * 3600;
            this.updateTimerDisplay(secondsRemaining);

        } else {
            const limitSeconds = this.selectedDurationMins * 60;
            const secondsRemaining = limitSeconds - elapsedSeconds;

            if (secondsRemaining <= 0) {
                this.stopCharging();
                return;
            }
            this.updateTimerDisplay(secondsRemaining);
        }

        this.costAccrued = this.energyDelivered * this.RATES[this.selectedSource];
    },

    updateTimerDisplay: function (seconds) {
        const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        document.getElementById('charge-timer').innerText = `${h}:${m}:${s}`;
    },

    stopCharging: function () {
        this.isCharging = false;
        clearInterval(this.timerInterval);
        this.goToCompletion();
    },

    // --- COMPLETION ---
    goToCompletion: function () {
        this.stepIndex = 7; this.updateProgressBar(7); this.switchView('view-completion');

        const diff = Math.floor((new Date() - this.sessionStart) / 1000);
        const m = Math.floor(diff / 60);

        document.getElementById('final-mode').innerText = this.chargingMode === 'full' ? "Full Charge" : "Time Limited";
        document.getElementById('final-soc').innerText = Math.floor(this.currentSOC) + "%";
        document.getElementById('final-time').innerText = `${m} min`;
        document.getElementById('final-kwh').innerText = this.energyDelivered.toFixed(2);
        document.getElementById('final-cost').innerText = `₹${this.costAccrued.toFixed(2)}`;
    },

    resetApp: function () {
        this.stepIndex = 0; this.updateProgressBar(0);
        this.selectedSource = null; this.selectedPayment = null;
        this.viewHistory = []; // Clear history
        document.getElementById('btn-to-mode').disabled = true;
        document.getElementById('btn-confirm-pay').disabled = true;
        document.querySelectorAll('.source-card').forEach(c => c.classList.remove('selected'));
        document.querySelectorAll('.pay-opt').forEach(c => c.classList.remove('selected'));

        this.currentSOC = Math.floor(Math.random() * 30) + 10;
        this.initialSessionSOC = this.currentSOC;

        this.switchView('view-welcome');
    }
};

document.addEventListener('DOMContentLoaded', () => { app.init(); });
