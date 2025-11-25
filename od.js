// Mapbox
const CONFIG = {
    TOKEN: 'pk.eyJ1IjoiZGltYXJsYWtzb25vIiwiYSI6ImNtYjZobTFoNzAxNXIyanNocXBmbXd5cWoifQ.navtVBVpp-0LhiLj8Dw65Q',
    OSRM_URL: "https://router.project-osrm.org",
    CENTER: [107.1730863, -6.3659088], 
    ZOOM: 16,
    PITCH: 65, 
    BEARING: -17.6
};

mapboxgl.accessToken = CONFIG.TOKEN;
let waypoints = []; // Store: {id, lng, lat, marker}

// Inisialisasi Peta
const map = new mapboxgl.Map({
    container: 'map',
    style: 'mapbox://styles/mapbox/standard', 
    center: CONFIG.CENTER,
    zoom: CONFIG.ZOOM,
    pitch: CONFIG.PITCH,
    bearing: CONFIG.BEARING,
    antialias: true
});

map.on('style.load', () => {
    map.setConfig('basemap', {
        'lightPreset': 'day', 
        'showPointOfInterestLabels': true
    });
});

// rute layer akan ditambahkan setelah peta dimuat
map.on('load', () => {
    // Tambahkan Source Kosong untuk Rute
    map.addSource('route', {
        'type': 'geojson',
        'data': {
            'type': 'Feature',
            'properties': {},
            'geometry': { 'type': 'LineString', 'coordinates': [] }
        }
    });

    // Tambahkan Layer Garis (Visualisasi Rute)
    map.addLayer({
        'id': 'route-line',
        'type': 'line',
        'source': 'route',
        'layout': {
            'line-join': 'round',
            'line-cap': 'round'
        },
        'paint': {
            'line-color': '#0051ff', // Warna Biru Neon
            'line-width': 8,         // Garis tebal
            'line-opacity': 0.9,
            // Fitur khusus Standard Style: membuat garis "bersinar" dalam bayangan
            'line-emissive-strength': 1.0 
        },
        // Pastikan garis muncul di atas elemen lain (fitur v3)
        'slot': 'top' 
    });
});

// Tambah Waypoint dengan Klik
map.on('click', (e) => {
    addWaypoint(e.lngLat);
});

function addWaypoint(lngLat) {
    const id = waypoints.length + 1;
    let color = '#3498db'; // Default (Biru)
    if (id === 1) color = '#2ecc71'; 

    const marker = new mapboxgl.Marker({ color: color, scale: 0.8 })
        .setLngLat(lngLat)
        .setPopup(new mapboxgl.Popup({ offset: 25 }).setHTML(`<b>Titik ${id}</b>`))
        .addTo(map);

    waypoints.push({ id, lng: lngLat.lng, lat: lngLat.lat, marker });
    updateMarkerColors();
    updateUI();
}

function updateMarkerColors() {
    if (waypoints.length > 1) {
        for (let i = 1; i < waypoints.length; i++) {
            const el = waypoints[i].marker.getElement();}
    }
}

function updateUI() {
    const count = waypoints.length;
    document.getElementById('point-count').innerText = `Jumlah Titik: ${count}`;
}

//TRIP OPTIMIZATION
async function optimizeTrip() {
    const outputDiv = document.getElementById('output-content');
    
    if (waypoints.length < 2) {
        alert("Mohon buat minimal 2 titik (Asal & Tujuan).");
        return;
    }

    outputDiv.innerHTML = "<p>⚡ Menghitung rute optimal A &rarr; Z...</p>";

    const profile = document.getElementById('profile').value;
    const coordsString = waypoints.map(wp => `${wp.lng},${wp.lat}`).join(';');

    // URL PARAMETERS PENTING:
    // roundtrip=false  -> Tidak kembali ke awal
    // source=first     -> Mulai dari titik pertama (fix)
    // destination=last -> Berakhir di titik terakhir (fix)
    const url = `${CONFIG.OSRM_URL}/trip/v1/${profile}/${coordsString}?roundtrip=false&source=first&destination=last&geometries=geojson&overview=full`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.code !== "Ok") throw new Error(data.message || "Gagal mengambil rute");

        // 1. Gambar Garis
        const routeGeoJSON = data.trips[0].geometry;
        drawRouteOnMap(routeGeoJSON);

        // 2. Tampilkan Info Text
        displayRouteInfo(data);

    } catch (error) {
        console.error("OSRM Error:", error);
        outputDiv.innerHTML = `<p style="color:red">Error: ${error.message}</p>`;
    }
}

// Helper: Gambar Garis ke Peta
function drawRouteOnMap(geojson) {
    const source = map.getSource('route');
    if (source) {
        source.setData({
            'type': 'Feature',
            'properties': {},
            'geometry': geojson
        });
    }

    // Fit Bounds (Zoom kamera agar seluruh rute terlihat)
    const bounds = new mapboxgl.LngLatBounds();
    geojson.coordinates.forEach(coord => bounds.extend(coord));
    map.fitBounds(bounds, { padding: 100, pitch: CONFIG.PITCH });
}

// Helper: Tampilkan Info HTML
function displayRouteInfo(data) {
    const outputDiv = document.getElementById('output-content');
    const trip = data.trips[0];
    
    // Sort waypoints berdasarkan urutan kunjungan
    const sortedWaypoints = data.waypoints.sort((a, b) => a.waypoint_index - b.waypoint_index);

    let html = `
        <div style="margin-bottom:10px;">
            <strong>Total Jarak:</strong> ${(trip.distance / 1000).toFixed(2)} km<br>
            <strong>Estimasi Waktu:</strong> ${(trip.duration / 60).toFixed(1)} menit
        </div>
        <hr>
        <strong>Urutan Perjalanan:</strong>
        <ol style="padding-left: 20px; margin-top:5px;">
    `;

    sortedWaypoints.forEach((wp, index) => {
        // wp.waypoint_index merujuk pada urutan input array waypoints kita
        // Kita tambah +1 agar sesuai label "Titik 1", "Titik 2", dst.
        const originalIndex = wp.waypoint_index + 1;
        let label = "";
        
        if (index === 0) label = " (Asal)";
        else if (index === sortedWaypoints.length - 1) label = " (Tujuan Akhir)";
        
        html += `<li>Ke <b>Titik ${originalIndex}</b> ${label}</li>`;
    });

    html += `</ol>`;
    outputDiv.innerHTML = html;
}

// Matrix Calculation
async function calculateMatrix() {
    const outputDiv = document.getElementById('output-content');
    if (waypoints.length < 2) {
        alert("Minimal 2 titik diperlukan.");
        return;
    }
    outputDiv.innerHTML = "<p>⏳ Menghitung Matrix...</p>";

    const profile = document.getElementById('profile').value;
    const coordsString = waypoints.map(wp => `${wp.lng},${wp.lat}`).join(';');
    const url = `${CONFIG.OSRM_URL}/table/v1/${profile}/${coordsString}?annotations=duration`;

    try {
        const response = await fetch(url);
        const data = await response.json();
        if (data.code !== "Ok") throw new Error(data.message);
        
        renderMatrixTable(data.durations);
    } catch (e) {
        outputDiv.innerHTML = `<p style="color:red">Error: ${e.message}</p>`;
    }
}

function renderMatrixTable(durations) {
    const n = durations.length;
    let html = '<h5>OD Matrix (Menit)</h5><div style="overflow-x:auto"><table>';
    
    html += '<tr><th>Ke &rarr;</th>'; 
    for (let j = 0; j < n; j++) html += `<th>T${j + 1}</th>`;
    html += '</tr>';

    for (let i = 0; i < n; i++) {
        html += `<tr><th>Dari T${i + 1}</th>`;
        for (let j = 0; j < n; j++) {
            let min = (durations[i][j] / 60).toFixed(0);
            let bg = (i === j) ? '#eee' : '#fff';
            html += `<td style="background:${bg}">${min}</td>`;
        }
        html += `</tr>`;
    }
    html += '</table></div>';
    document.getElementById('output-content').innerHTML = html;
}

// reset map
function resetMap() {
    waypoints.forEach(wp => wp.marker.remove());
    waypoints = [];
    
    document.getElementById('point-count').innerText = "Jumlah Titik: 0";
    document.getElementById('output-content').innerHTML = '<p class="empty-state">Siap dimulai.</p>';
    
    // Kosongkan Garis Rute
    if (map.getSource('route')) {
        map.getSource('route').setData({
            'type': 'Feature',
            'geometry': { 'type': 'LineString', 'coordinates': [] }
        });
    }
    
    // Reset Kamera
    map.flyTo({
        center: CONFIG.CENTER,
        zoom: CONFIG.ZOOM,
        pitch: CONFIG.PITCH,
        bearing: CONFIG.BEARING
    });
}