// ==================== CONSTANTS ====================
const SAMPLE_CSV = `superficie,precio
50,150000
65,180000
80,220000
95,250000
110,280000
125,320000
140,360000
155,400000
170,440000
185,480000
200,520000
220,580000
240,640000
260,700000
280,760000`;

const TRAINING_CONFIG = {
    DURATION: 1200,
    INTERVAL: 100,
    INCREMENT: 10
};

// ==================== STATE ====================
let trainingData = [];
let model = null;
let chart = null;

// ==================== BUSINESS LOGIC ====================
const parseCSV = (csvText) => {
    const lines = csvText.trim().split('\n');
    return lines.slice(1).map(line => {
        const [superficie, precio] = line.split(',').map(parseFloat);
        return { superficie, precio };
    });
};

const calculateLinearRegression = (data) => {
    const n = data.length;
    const sumX = data.reduce((sum, d) => sum + d.superficie, 0);
    const sumY = data.reduce((sum, d) => sum + d.precio, 0);
    const sumXY = data.reduce((sum, d) => sum + d.superficie * d.precio, 0);
    const sumX2 = data.reduce((sum, d) => sum + d.superficie * d.superficie, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
};

const calculateMetrics = (data, model) => {
    const n = data.length;
    const meanY = data.reduce((sum, d) => sum + d.precio, 0) / n;
    const predictions = data.map(d => predictPrice(model, d.superficie));

    const ssRes = data.reduce((sum, d, i) =>
        sum + Math.pow(d.precio - predictions[i], 2), 0);
    const ssTot = data.reduce((sum, d) =>
        sum + Math.pow(d.precio - meanY, 2), 0);
    const r2 = 1 - (ssRes / ssTot);

    const mae = data.reduce((sum, d, i) =>
        sum + Math.abs(d.precio - predictions[i]), 0) / n;

    return { r2: r2.toFixed(4), mae: mae.toFixed(2) };
};

const predictPrice = (model, superficie) => {
    return model.slope * superficie + model.intercept;
};

// ==================== FILE UTILITIES ====================
const downloadCSV = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'datos_casas.csv';
    link.click();
    window.URL.revokeObjectURL(url);
};

const readFile = (file, callback) => {
    const reader = new FileReader();
    reader.onload = (e) => callback(e.target.result);
    reader.readAsText(file);
};

// ==================== FORMAT UTILITIES ====================
const formatCurrency = (value) => {
    return `$${parseFloat(value).toLocaleString()}`;
};

// ==================== UI UPDATES ====================
const updateDataPreview = (data) => {
    const preview = document.getElementById('dataPreview');
    const maxItems = 5;

    let html = `<p class="text-sm font-semibold text-gray-700 mb-2">
        Datos cargados (${data.length} registros):
    </p>`;

    data.slice(0, maxItems).forEach(item => {
        html += `<p class="text-xs text-gray-600">
            ${item.superficie}m² → ${formatCurrency(item.precio)}
        </p>`;
    });

    if (data.length > maxItems) {
        html += `<p class="text-xs text-gray-500 italic">
            ... y ${data.length - maxItems} más
        </p>`;
    }

    preview.innerHTML = html;
};

const updateProgress = (progress) => {
    document.getElementById('progressBar').style.width = `${progress}%`;
    document.getElementById('progressText').textContent = `${progress}%`;
};

const showProgress = (show) => {
    const container = document.getElementById('progressContainer');
    if (show) {
        container.classList.remove('hidden');
    } else {
        container.classList.add('hidden');
    }
};

const showMetrics = (metrics, model) => {
    document.getElementById('r2Value').textContent = metrics.r2;
    document.getElementById('maeValue').textContent = `$${metrics.mae}`;
    document.getElementById('equationValue').textContent =
        `y = ${model.slope.toFixed(2)}x + ${model.intercept.toFixed(2)}`;
    document.getElementById('metricsContainer').classList.remove('hidden');
};

const showResult = (superficie, precio) => {
    document.getElementById('resultSuperficie').textContent = superficie;
    document.getElementById('resultPrice').textContent = formatCurrency(precio);
    document.getElementById('resultContainer').classList.remove('hidden');
    document.getElementById('warningContainer').classList.add('hidden');
};

const enablePrediction = (enabled) => {
    document.getElementById('btnPredict').disabled = !enabled;
    if (enabled) {
        document.getElementById('warningContainer').classList.add('hidden');
    }
};

// ==================== CHART ====================
const initChart = () => {
    const ctx = document.getElementById('chartCanvas').getContext('2d');
    chart = new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Datos Reales',
                data: [],
                backgroundColor: 'rgba(59, 130, 246, 0.5)',
                borderColor: 'rgba(59, 130, 246, 1)',
                pointRadius: 5
            }, {
                label: 'Línea de Regresión',
                data: [],
                type: 'line',
                borderColor: 'rgba(239, 68, 68, 1)',
                borderWidth: 2,
                pointRadius: 0,
                fill: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                x: {
                    title: { display: true, text: 'Superficie (m²)' },
                    type: 'linear',
                    position: 'bottom'
                },
                y: {
                    title: { display: true, text: 'Precio ($)' }
                }
            }
        }
    });
};

const updateChart = (data, model) => {
    chart.data.datasets[0].data = data.map(d => ({ x: d.superficie, y: d.precio }));

    if (model) {
        const minX = Math.min(...data.map(d => d.superficie));
        const maxX = Math.max(...data.map(d => d.superficie));
        chart.data.datasets[1].data = [
            { x: minX, y: predictPrice(model, minX) },
            { x: maxX, y: predictPrice(model, maxX) }
        ];
    }

    chart.update();
};

// ==================== TRAINING ====================
const trainModel = () => {
    if (trainingData.length === 0) return;

    showProgress(true);
    document.getElementById('btnTrain').disabled = true;

    let progress = 0;
    const interval = setInterval(() => {
        progress += TRAINING_CONFIG.INCREMENT;
        updateProgress(Math.min(progress, 100));

        if (progress >= 100) {
            clearInterval(interval);
        }
    }, TRAINING_CONFIG.INTERVAL);

    setTimeout(() => {
        model = calculateLinearRegression(trainingData);
        const metrics = calculateMetrics(trainingData, model);

        showMetrics(metrics, model);
        updateChart(trainingData, model);
        enablePrediction(true);

        document.getElementById('btnTrain').disabled = false;
        showProgress(false);
        updateProgress(0);
    }, TRAINING_CONFIG.DURATION);
};

// ==================== EVENT HANDLERS ====================
const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    readFile(file, (content) => {
        trainingData = parseCSV(content);
        updateDataPreview(trainingData);
        updateChart(trainingData, null);
    });
};

const handlePrediction = () => {
    const superficie = parseFloat(document.getElementById('inputSuperficie').value);
    if (!model || !superficie) return;

    const precio = predictPrice(model, superficie);
    showResult(superficie, precio.toFixed(2));
};

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    trainingData = parseCSV(SAMPLE_CSV);
    updateDataPreview(trainingData);
    initChart();
    updateChart(trainingData, null);

    document.getElementById('btnDownload').addEventListener('click', downloadCSV);
    document.getElementById('fileInput').addEventListener('change', handleFileUpload);
    document.getElementById('btnTrain').addEventListener('click', trainModel);
    document.getElementById('btnPredict').addEventListener('click', handlePrediction);
});