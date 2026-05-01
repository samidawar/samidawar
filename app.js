document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const videoInstance = document.getElementById('camera-stream');
    const pitchDisplay = document.getElementById('current-pitch');
    const btnBase = document.getElementById('btn-base');
    const btnTop = document.getElementById('btn-top');
    const valBase = document.getElementById('val-base');
    const valTop = document.getElementById('val-top');
    const resultHeight = document.getElementById('result-height');
    const btnSave = document.getElementById('btn-save');
    const btnToggleRecords = document.getElementById('btn-toggle-records');
    const recordsSheet = document.getElementById('records-sheet');
    const recordsList = document.getElementById('records-list');
    const requestSensorBtn = document.getElementById('request-sensor-btn');

    const distanceInput = document.getElementById('distance-input');
    const autoDistanceCheckbox = document.getElementById('auto-distance-checkbox');
    const phoneHeightGroup = document.getElementById('phone-height-group');
    const phoneHeightInput = document.getElementById('phone-height-input');
    const dbhInput = document.getElementById('dbh-input');
    const speciesInput = document.getElementById('species-input');

    // Modals & New Elements
    const splashScreen = document.getElementById('splash-screen');
    const toastContainer = document.getElementById('toast-container');
    const aboutModal = document.getElementById('about-modal');
    const btnAbout = document.getElementById('btn-about');
    const btnCloseAbout = document.getElementById('btn-close-about');
    const btnNewTree = document.getElementById('btn-new-tree');
    const btnClearAll = document.getElementById('btn-clear-all');
    const btnExportCsv = document.getElementById('btn-export-csv');
    const photoCanvas = document.getElementById('photo-canvas');
    const dbhCalStatus = document.getElementById('dbh-cal-status');
    const recordCount = document.getElementById('record-count');
    const recordsSummary = document.getElementById('records-summary');

    // Steps
    const steps = [
        document.getElementById('step-1'),
        document.getElementById('step-2'),
        document.getElementById('step-3'),
        document.getElementById('step-4')
    ];

    // DBH Optical UI Elements
    const btnCalibrateMode = document.getElementById('btn-calibrate-mode');
    const btnMeasureDbh = document.getElementById('btn-measure-dbh');
    const dbhOverlay = document.getElementById('dbh-overlay');
    const btnCloseDbh = document.getElementById('btn-close-dbh');
    const caliperBox = document.getElementById('caliper-box');
    const caliperSlider = document.getElementById('caliper-slider');
    const calibrationInputs = document.getElementById('calibration-inputs');
    const refDistInput = document.getElementById('ref-dist-input');
    const refDbhInput = document.getElementById('ref-dbh-input');
    const measureResultDisplay = document.getElementById('measure-result-display');
    const liveDbhValue = document.getElementById('live-dbh-value');
    const btnSaveDbh = document.getElementById('btn-save-dbh');
    const dbhOverlayTitle = document.getElementById('dbh-overlay-title');

    // --- App State ---
    let currentPitch = 0;
    let baseAngle = null;
    let topAngle = null;
    let computedHeight = null;
    let calibrationRatio = parseFloat(localStorage.getItem('dbhCalibrationRatio')) || null;
    let isCalibrationMode = false;
    let records = [];

    // --- 1. PWA & Splash Screen ---
    setTimeout(() => {
        if(splashScreen) {
            splashScreen.style.opacity = '0';
            setTimeout(() => splashScreen.style.display = 'none', 500);
        }
    }, 1500);

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch(console.error);
    }

    // --- 2. Toasts & Helpers ---
    function showToast(message, type = 'error') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        const icon = type === 'error' ? '&#9888;' : (type === 'success' ? '&#10003;' : '&#8505;');
        toast.innerHTML = `<span style="font-size:1.2rem;">${icon}</span><span>${message}</span>`;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    function updateSteps() {
        steps.forEach(s => s.classList.remove('active'));
        if (!distanceInput.value && !autoDistanceCheckbox.checked) {
            steps[0].classList.add('active');
        } else if (baseAngle === null) {
            steps[1].classList.add('active');
        } else if (topAngle === null) {
            steps[2].classList.add('active');
        } else {
            steps[3].classList.add('active');
        }
    }

    function updateCalibrationStatus() {
        if (calibrationRatio) {
            dbhCalStatus.innerHTML = '&#10003; Calibrated';
            dbhCalStatus.style.color = 'var(--primary)';
        } else {
            dbhCalStatus.innerHTML = '&#10007; Uncalibrated';
            dbhCalStatus.style.color = 'var(--danger)';
        }
    }
    updateCalibrationStatus();

    // --- 3. Database (IndexedDB) ---
    const DB_NAME = 'ForestMeasureDB';
    const STORE_NAME = 'records';
    let db;

    function initDB() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = e => {
                db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                }
            };
            req.onsuccess = e => {
                db = e.target.result;
                migrateLocalStorage();
                loadRecords();
                resolve();
            };
            req.onerror = e => reject(e.target.error);
        });
    }

    function migrateLocalStorage() {
        const oldData = localStorage.getItem('treeRecords');
        if (oldData) {
            try {
                const parsed = JSON.parse(oldData);
                if (parsed.length > 0) {
                    const tx = db.transaction(STORE_NAME, 'readwrite');
                    const store = tx.objectStore(STORE_NAME);
                    parsed.forEach(r => store.put(r));
                    tx.oncomplete = () => {
                        localStorage.removeItem('treeRecords');
                        loadRecords();
                    };
                }
            } catch (err) { console.error(err); }
        }
    }

    function loadRecords() {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = e => {
            records = e.target.result || [];
            renderRecords();
        };
    }

    function saveRecordToDB(record) {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.add(record);
        tx.oncomplete = () => loadRecords();
    }

    function deleteRecord(id) {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => loadRecords();
    }

    initDB();

    // --- 4. Camera & Sensors ---
    async function initCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            });
            videoInstance.srcObject = stream;
        } catch (err) {
            console.error("Camera error:", err);
            showToast("Camera access denied or unavailable.");
            pitchDisplay.innerHTML = "Err";
        }
    }
    initCamera();

    const angleBuffer = [];
    function getMedian(arr) {
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    function handleOrientation(event) {
        if (event.beta !== null) {
            let orientation = (screen.orientation || {}).type || "";
            let pitchRaw;
            
            if (orientation.includes("landscape")) {
                // Approximate fallback for landscape
                pitchRaw = event.gamma > 0 ? 90 - event.gamma : -90 - event.gamma;
            } else {
                pitchRaw = 90 - event.beta;
            }

            // Rolling median
            angleBuffer.push(pitchRaw);
            if (angleBuffer.length > 10) angleBuffer.shift();
            
            currentPitch = getMedian(angleBuffer);
            pitchDisplay.innerHTML = `${currentPitch.toFixed(1)}&deg;`;
        }
    }

    function startSensors() {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
            DeviceOrientationEvent.requestPermission()
                .then(state => {
                    if (state === 'granted') {
                        window.addEventListener('deviceorientation', handleOrientation, true);
                        requestSensorBtn.classList.add('hidden');
                    } else {
                        showToast("Sensor permission denied.");
                    }
                }).catch(console.error);
        } else {
            window.addEventListener('deviceorientation', handleOrientation, true);
        }
    }

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        requestSensorBtn.classList.remove('hidden');
        requestSensorBtn.addEventListener('click', startSensors);
    } else {
        startSensors();
    }

    // --- 5. Calculation Logic ---
    function degreesToRadians(degrees) { return degrees * (Math.PI / 180); }

    function calculateDistance() {
        if (!autoDistanceCheckbox.checked || baseAngle === null) return;
        
        const phoneHeight = parseFloat(phoneHeightInput.value);
        if (isNaN(phoneHeight) || phoneHeight <= 0) {
            showToast("Please enter a valid phone height.");
            return;
        }

        const absBaseAngle = Math.abs(baseAngle);
        if (absBaseAngle < 0.1) {
            showToast("Angle too shallow for auto-distance.");
            return;
        }
        
        const calcDist = phoneHeight / Math.tan(degreesToRadians(absBaseAngle));
        distanceInput.value = calcDist.toFixed(2);
        
        distanceInput.style.backgroundColor = 'rgba(76, 175, 80, 0.5)';
        setTimeout(() => distanceInput.style.backgroundColor = '', 500);
        updateSteps();
    }

    function calculateHeight() {
        if (baseAngle !== null && topAngle !== null) {
            if (autoDistanceCheckbox.checked) calculateDistance();

            const distance = parseFloat(distanceInput.value);
            if (isNaN(distance) || distance <= 0) {
                showToast("Please enter a valid distance.");
                computedHeight = null;
                resultHeight.innerHTML = "-- m";
                btnSave.disabled = true;
                return;
            }

            const radBase = degreesToRadians(baseAngle);
            const radTop = degreesToRadians(topAngle);
            computedHeight = Math.abs(distance * (Math.tan(radTop) - Math.tan(radBase)));

            if (computedHeight > 0) {
                resultHeight.innerHTML = `${computedHeight.toFixed(2)} m`;
                btnSave.disabled = false;
                updateSteps();
            } else {
                resultHeight.innerHTML = "Err";
                btnSave.disabled = true;
            }
        }
    }

    // --- 6. Input Events ---
    btnBase.addEventListener('click', () => {
        baseAngle = currentPitch;
        valBase.innerHTML = `${baseAngle.toFixed(1)}&deg;`;
        btnBase.classList.remove('pulse-anim');
        void btnBase.offsetWidth; 
        btnBase.classList.add('pulse-anim', 'active');
        showToast(`🔒 Base Locked: ${baseAngle.toFixed(1)}°`, 'success');
        if (autoDistanceCheckbox.checked) calculateDistance();
        calculateHeight();
        updateSteps();
    });

    btnTop.addEventListener('click', () => {
        topAngle = currentPitch;
        valTop.innerHTML = `${topAngle.toFixed(1)}&deg;`;
        btnTop.classList.remove('pulse-anim');
        void btnTop.offsetWidth; 
        btnTop.classList.add('pulse-anim', 'active');
        showToast(`🔒 Top Locked: ${topAngle.toFixed(1)}°`, 'success');
        calculateHeight();
        updateSteps();
    });

    distanceInput.addEventListener('input', () => {
        calculateHeight();
        updateSteps();
    });
    
    autoDistanceCheckbox.addEventListener('change', () => {
        phoneHeightGroup.style.display = autoDistanceCheckbox.checked ? 'flex' : 'none';
        distanceInput.readOnly = autoDistanceCheckbox.checked;
        distanceInput.style.opacity = autoDistanceCheckbox.checked ? '0.7' : '1';
        if (autoDistanceCheckbox.checked && baseAngle !== null) {
            calculateDistance();
            calculateHeight();
        }
        updateSteps();
    });

    phoneHeightInput.addEventListener('input', () => {
        if(autoDistanceCheckbox.checked && baseAngle !== null) {
            calculateDistance();
            calculateHeight();
        }
    });

    // --- 7. Save & Export Logic ---
    function captureThumbnail() {
        if (videoInstance.readyState === videoInstance.HAVE_ENOUGH_DATA) {
            photoCanvas.width = videoInstance.videoWidth / 4;
            photoCanvas.height = videoInstance.videoHeight / 4;
            const ctx = photoCanvas.getContext('2d');
            ctx.drawImage(videoInstance, 0, 0, photoCanvas.width, photoCanvas.height);
            return photoCanvas.toDataURL('image/jpeg', 0.5);
        }
        return null;
    }

    btnSave.addEventListener('click', () => {
        if (!computedHeight) return;

        btnSave.innerText = "Saving...";
        const doSave = (lat, lng) => {
            const dbhVal = parseFloat(dbhInput.value);
            let ba = 0, vol = 0;
            if (!isNaN(dbhVal) && dbhVal > 0) {
                ba = Math.PI * Math.pow(dbhVal / 200, 2);
                vol = ba * computedHeight * 0.5; // Assumed form factor 0.5
            }

            const record = {
                id: Date.now(),
                date: new Date().toLocaleString(),
                species: speciesInput.value || 'Unknown',
                distance: parseFloat(distanceInput.value),
                dbh: isNaN(dbhVal) ? 'N/A' : dbhVal.toFixed(1),
                height: computedHeight.toFixed(2),
                baseAngle,
                topAngle,
                lat: lat || null,
                lng: lng || null,
                ba: ba > 0 ? ba.toFixed(4) : 'N/A',
                vol: vol > 0 ? vol.toFixed(4) : 'N/A',
                thumbnail: captureThumbnail()
            };

            saveRecordToDB(record);
            showToast("Record saved successfully!", "success");
            
            // New tree reset
            btnNewTree.click();
            btnSave.innerText = "Save Record";
        };

        if ('geolocation' in navigator) {
            navigator.geolocation.getCurrentPosition(
                pos => doSave(pos.coords.latitude, pos.coords.longitude),
                err => doSave(null, null),
                { timeout: 3000 }
            );
        } else {
            doSave(null, null);
        }
    });

    btnNewTree.addEventListener('click', () => {
        baseAngle = null;
        topAngle = null;
        computedHeight = null;
        valBase.innerHTML = "--";
        valTop.innerHTML = "--";
        resultHeight.innerHTML = "-- m";
        btnBase.classList.remove('active');
        btnTop.classList.remove('active');
        btnSave.disabled = true;
        updateSteps();
    });

    btnClearAll.addEventListener('click', () => {
        btnNewTree.click();
        distanceInput.value = '';
        speciesInput.value = '';
        dbhInput.value = '';
        updateSteps();
    });

    // --- 8. UI Interactions ---
    btnToggleRecords.addEventListener('click', () => recordsSheet.classList.toggle('open'));

    function renderRecords() {
        recordCount.innerText = records.length;
        if (records.length === 0) {
            recordsList.innerHTML = '<p class="empty-state">No records yet.</p>';
            recordsSummary.style.display = 'none';
            return;
        }

        recordsList.innerHTML = '';
        const sorted = [...records].reverse();
        
        let sumH = 0, sumDBH = 0, sumBA = 0, dbhCount = 0;

        sorted.forEach(rec => {
            sumH += parseFloat(rec.height);
            if (rec.dbh !== 'N/A') {
                sumDBH += parseFloat(rec.dbh);
                sumBA += parseFloat(rec.ba);
                dbhCount++;
            }

            const el = document.createElement('div');
            el.className = 'record-item';
            el.innerHTML = `
                <div style="display: flex; justify-content: space-between;">
                    <div class="record-title">${rec.species} - ${rec.height} m</div>
                    <button class="icon-btn-small btn-del-record" data-id="${rec.id}" style="color:var(--danger); background:none; border:none; cursor:pointer;">&#10005;</button>
                </div>
                <div class="record-details">
                    <span>Dist: ${rec.distance}m</span>
                    <span>DBH: ${rec.dbh} ${rec.dbh !== 'N/A' ? 'cm' : ''}</span>
                </div>
                <div class="record-details" style="font-size:0.75rem; margin-top:4px; opacity:0.7;">
                    ${rec.date} ${rec.lat ? `&middot; GPS: ${rec.lat.toFixed(4)}, ${rec.lng.toFixed(4)}` : ''}
                </div>
            `;
            recordsList.appendChild(el);
        });

        // Add delete event listeners
        document.querySelectorAll('.btn-del-record').forEach(btn => {
            btn.addEventListener('click', (e) => {
                if(confirm("Delete this record?")) {
                    deleteRecord(Number(e.target.dataset.id));
                }
            });
        });

        // Update summary
        document.getElementById('summary-h').innerText = (sumH / records.length).toFixed(1);
        document.getElementById('summary-dbh').innerText = dbhCount > 0 ? (sumDBH / dbhCount).toFixed(1) : 0;
        document.getElementById('summary-ba').innerText = sumBA.toFixed(3);
        recordsSummary.style.display = 'flex';
    }

    btnExportCsv.addEventListener('click', () => {
        if(records.length === 0) return showToast("No records to export");
        const headers = ['ID','Date','Species','Height_m','DBH_cm','Distance_m','BaseAngle','TopAngle','Lat','Lng','BasalArea_m2','Volume_m3'];
        const rows = records.map(r => [r.id, `"${r.date}"`, `"${r.species}"`, r.height, r.dbh, r.distance, r.baseAngle, r.topAngle, r.lat||'', r.lng||'', r.ba||'', r.vol||'']);
        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ForestMeasure_Export_${Date.now()}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
    });

    // --- 9. DBH Optical & Modals ---
    btnAbout.addEventListener('click', () => aboutModal.classList.remove('hidden'));
    btnCloseAbout.addEventListener('click', () => aboutModal.classList.add('hidden'));

    function openDbhOverlay(isCalibration) {
        isCalibrationMode = isCalibration;
        dbhOverlay.classList.remove('hidden');
        if (isCalibration) {
            dbhOverlayTitle.innerText = "Calibrate Camera";
            calibrationInputs.classList.remove('hidden');
            measureResultDisplay.classList.add('hidden');
            btnSaveDbh.innerText = "Save Calibration";
        } else {
            dbhOverlayTitle.innerText = "Measure DBH";
            calibrationInputs.classList.add('hidden');
            measureResultDisplay.classList.remove('hidden');
            btnSaveDbh.innerText = "Save DBH";
            if (!calibrationRatio) {
                showToast("Camera not calibrated! Tap 'Calibrate DBH' first.");
                closeDbhOverlay();
                return;
            }
            if (isNaN(parseFloat(distanceInput.value))) {
                showToast("Please fill in the Distance to the tree first!");
                closeDbhOverlay();
                return;
            }
        }
        caliperSlider.value = 100;
        updateCaliperWidth();
    }
    
    function closeDbhOverlay() { dbhOverlay.classList.add('hidden'); }
    
    function updateCaliperWidth() {
        const pixelWidth = parseInt(caliperSlider.value);
        caliperBox.style.width = `${pixelWidth}px`;
        if (!isCalibrationMode && calibrationRatio) {
            const currentDist = parseFloat(distanceInput.value);
            if (!isNaN(currentDist) && currentDist > 0) {
                liveDbhValue.innerText = `${((pixelWidth / calibrationRatio) * currentDist).toFixed(1)} cm`;
            }
        }
    }
    
    btnCalibrateMode.addEventListener('click', () => openDbhOverlay(true));
    btnMeasureDbh.addEventListener('click', () => openDbhOverlay(false));
    btnCloseDbh.addEventListener('click', closeDbhOverlay);
    caliperSlider.addEventListener('input', updateCaliperWidth);
    
    btnSaveDbh.addEventListener('click', () => {
        const pixelWidth = parseInt(caliperSlider.value);
        if (isCalibrationMode) {
            const refDist = parseFloat(refDistInput.value);
            const refDbh = parseFloat(refDbhInput.value);
            if (isNaN(refDist) || isNaN(refDbh)) return showToast("Enter valid reference values.");
            calibrationRatio = pixelWidth / (refDbh / refDist);
            localStorage.setItem('dbhCalibrationRatio', calibrationRatio);
            updateCalibrationStatus();
            showToast("Calibration Saved!", "success");
        } else {
            const currentDist = parseFloat(distanceInput.value);
            dbhInput.value = ((pixelWidth / calibrationRatio) * currentDist).toFixed(1);
        }
        closeDbhOverlay();
    });

    updateSteps();
});
