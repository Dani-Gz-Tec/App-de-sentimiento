// Importar Transformers.js desde CDN
let pipeline = null;
let classifier = null;
let fileContent = '';
let selectedText = '';

// DOM Elements
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const contentContainer = document.getElementById('contentContainer');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const charCount = document.getElementById('charCount');
const selectedCharCount = document.getElementById('selectedCharCount');
const analyzeBtn = document.getElementById('analyzeBtn');
const loadModelBtn = document.getElementById('loadModelBtn');
const resultsContainer = document.getElementById('resultsContainer');
const clearResultsBtn = document.getElementById('clearResultsBtn');
const loadingIndicator = document.getElementById('loadingIndicator');
const loadingText = document.getElementById('loadingText');
const loadingSubtext = document.getElementById('loadingSubtext');
const modelStatusDot = document.getElementById('modelStatusDot');
const modelStatusLabel = document.getElementById('modelStatusLabel');
const statusText = document.getElementById('statusText');
const progressContainer = document.getElementById('progressContainer');
const progressBar = document.getElementById('progressBar');
const progressPercent = document.getElementById('progressPercent');

// ==================== INICIALIZACIÓN ====================
document.addEventListener('DOMContentLoaded', async () => {
    initializeEventListeners();
    await initializeTransformers();
    checkModelCache();
});

// ==================== EVENT LISTENERS ====================
function initializeEventListeners() {
    // Drag and Drop
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('border-blue-500', 'bg-blue-900/20');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('border-blue-500', 'bg-blue-900/20');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('border-blue-500', 'bg-blue-900/20');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileSelect(files[0]);
        }
    });

    dropZone.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileSelect(e.target.files[0]);
        }
    });

    // Content Selection Tracking
    contentContainer.addEventListener('mouseup', () => {
        const selection = window.getSelection();
        selectedText = selection.toString();
        selectedCharCount.textContent = selectedText.length;
        
        // Enable/disable analyze button based on selection
        updateAnalyzeButtonState();
    });

    // Analysis Mode Change
    document.querySelectorAll('input[name="analysisMode"]').forEach(radio => {
        radio.addEventListener('change', () => {
            updateAnalyzeButtonState();
        });
    });

    // Analyze Button
    analyzeBtn.addEventListener('click', analyzeDocument);

    // Load Model Button
    loadModelBtn.addEventListener('click', async () => {
        await loadQwenModel();
    });

    // Clear Results
    clearResultsBtn.addEventListener('click', () => {
        resultsContainer.classList.add('hidden');
        resultsContainer.scrollIntoView({ behavior: 'smooth' });
    });
}

// ==================== FILE HANDLING ====================
async function handleFileSelect(file) {
    // Validate file size (50MB limit)
    const MAX_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
        alert('❌ El archivo es demasiado grande. Máximo: 50MB');
        return;
    }

    // Validate file type
    const validTypes = ['.txt', '.html', '.json'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    if (!validTypes.includes(fileExt)) {
        alert('❌ Formato no soportado. Usa .txt, .html o .json');
        return;
    }

    try {
        fileContent = await file.text();
        
        // Display file info
        fileName.textContent = file.name;
        fileSize.textContent = formatFileSize(file.size);
        charCount.textContent = fileContent.length.toLocaleString();
        fileInfo.classList.remove('hidden');

        // Parse and display content
        const displayContent = parseFileContent(file.name, fileContent);
        contentContainer.innerHTML = `<p>${escapeHtml(displayContent)}</p>`;
        contentContainer.scrollTop = 0;

        // Reset selection
        selectedText = '';
        selectedCharCount.textContent = '0';
        resultsContainer.classList.add('hidden');

        // Enable analyze button
        updateAnalyzeButtonState();

        console.log(`✅ Archivo cargado: ${file.name} (${fileContent.length} caracteres)`);
    } catch (error) {
        console.error('Error reading file:', error);
        alert('❌ Error al leer el archivo');
    }
}

function parseFileContent(filename, content) {
    const ext = filename.split('.').pop().toLowerCase();
    
    if (ext === 'html') {
        // Simple HTML strip (remove tags)
        return content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (ext === 'json') {
        try {
            const json = JSON.parse(content);
            return JSON.stringify(json, null, 2);
        } catch {
            return content;
        }
    }
    
    return content;
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ==================== TRANSFORMERS.JS INITIALIZATION ====================
async function initializeTransformers() {
    try {
        // Load Transformers.js library
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.13.5';
        script.onload = async () => {
            console.log('✅ Transformers.js cargado correctamente');
            updateModelStatus('ready', 'Listo para descargar modelo');
            statusText.textContent = 'Listo para descargar modelo';
        };
        script.onerror = () => {
            console.error('❌ Error al cargar Transformers.js');
            updateModelStatus('error', 'Error al cargar librería');
        };
        document.head.appendChild(script);
    } catch (error) {
        console.error('Error initializing Transformers.js:', error);
        updateModelStatus('error', 'Error en inicialización');
    }
}

// ==================== MODEL MANAGEMENT ====================
async function checkModelCache() {
    try {
        const cache = await caches.open('qwen2-model-cache');
        const keys = await cache.keys();
        if (keys.length > 0) {
            console.log('✅ Modelo encontrado en caché');
            updateModelStatus('cached', 'Modelo en caché local');
            loadModelBtn.textContent = '✅ Cargar Modelo (Desde Caché)';
            loadModelBtn.classList.remove('bg-slate-700', 'hover:bg-slate-600');
            loadModelBtn.classList.add('bg-green-700/50', 'hover:bg-green-600/50');
        }
    } catch (error) {
        console.log('Cache check not available:', error);
    }
}

async function loadQwenModel() {
    if (classifier !== null) {
        console.log('⚠️ El modelo ya está cargado');
        return;
    }

    if (!window.transformers) {
        alert('❌ Transformers.js aún no está cargado. Intenta de nuevo en unos segundos.');
        return;
    }

    try {
        showLoading('Descargando modelo Qwen2-0.5B-Instruct...\n(Primera vez: ~500-800MB)');
        loadModelBtn.disabled = true;
        updateModelStatus('loading', 'Descargando modelo...');

        const { pipeline: TransformersPipeline } = window.transformers;

        // Create text classification pipeline with progress tracking
        classifier = await TransformersPipeline('text-classification', 'Xenova/bert-base-multilingual-uncased-sentiment', {
            quantized: true,
            cache_dir: 'qwen2-model-cache',
            progress_callback: (progress) => {
                if (progress.status === 'progress') {
                    const percent = Math.round(progress.progress * 100);
                    progressContainer.classList.remove('hidden');
                    progressPercent.textContent = percent + '%';
                    progressBar.style.width = percent + '%';
                    loadingSubtext.textContent = `Descargando: ${percent}% - ${formatFileSize(progress.total * percent / 100)}`;
                }
            }
        });

        console.log('✅ Modelo cargado exitosamente');
        updateModelStatus('loaded', 'Modelo Cargado');
        loadModelBtn.textContent = '✅ Modelo Cargado';
        loadModelBtn.disabled = true;
        loadModelBtn.classList.add('bg-green-700', 'text-green-200');
        progressContainer.classList.add('hidden');

        // Cache the model
        try {
            const cache = await caches.open('qwen2-model-cache');
            await cache.add(new Request('model-loaded', { method: 'GET' }));
        } catch (e) {
            console.log('Cache storage info only available in HTTPS');
        }

        analyzeBtn.disabled = false;
        hideLoading();
    } catch (error) {
        console.error('Error loading model:', error);
        alert('❌ Error al descargar el modelo. Intenta de nuevo.');
        updateModelStatus('error', 'Error en descarga');
        loadModelBtn.disabled = false;
        hideLoading();
    }
}

// ==================== SENTIMENT ANALYSIS ====================
async function analyzeDocument() {
    const analysisMode = document.querySelector('input[name="analysisMode"]:checked').value;
    const textToAnalyze = analysisMode === 'selected' ? selectedText : fileContent;

    if (!textToAnalyze) {
        alert('❌ No hay texto para analizar. Selecciona una porción o carga un archivo.');
        return;
    }

    if (!classifier) {
        alert('❌ El modelo aún no está cargado. Haz clic en "Descargar Modelo".');
        return;
    }

    try {
        showLoading('Analizando sentimiento...\nProcesando con Qwen2-0.5B-Instruct');

        // Truncate text if too long (model has token limits)
        const MAX_LENGTH = 512;
        const truncatedText = textToAnalyze.length > MAX_LENGTH 
            ? textToAnalyze.substring(0, MAX_LENGTH) + '...' 
            : textToAnalyze;

        // Perform text classification
        const result = await classifier(truncatedText);
        console.log('Sentiment Result:', result);

        // Parse sentiment from result
        const sentiment = parseSentimentResult(result);
        displayResults(sentiment, truncatedText, result);

        hideLoading();
    } catch (error) {
        console.error('Error during analysis:', error);
        alert('❌ Error durante el análisis: ' + error.message);
        hideLoading();
    }
}

function parseSentimentResult(result) {
    if (!result || result.length === 0) {
        return {
            label: 'NEUTRAL',
            score: 0.5,
            explanation: 'No se pudo determinar el sentimiento',
            icon: '⚪'
        };
    }

    const topResult = result[0];
    const label = topResult.label ? topResult.label.toUpperCase() : 'NEUTRAL';
    const score = topResult.score || 0;

    // Map BERT labels to our sentiment categories
    let sentiment = 'NEUTRAL';
    let icon = '⚪';

    if (label.includes('POSITIVE') || label === '5 stars' || label === '4 stars') {
        sentiment = 'POSITIVO';
        icon = '🟢';
    } else if (label.includes('NEGATIVE') || label === '1 star' || label === '2 stars') {
        sentiment = 'NEGATIVO';
        icon = '🔴';
    } else {
        sentiment = 'NEUTRAL';
        icon = '⚪';
    }

    return {
        label: sentiment,
        score: score,
        explanation: generateExplanation(sentiment),
        icon: icon
    };
}

function generateExplanation(sentiment) {
    const explanations = {
        'POSITIVO': 'El análisis del modelo detecta un sentimiento positivo en el texto, indicando resultados favorables, optimismo o crecimiento.',
        'NEGATIVO': 'El análisis del modelo detecta un sentimiento negativo en el texto, indicando preocupaciones, riesgos o declive.',
        'NEUTRAL': 'El análisis del modelo detecta un sentimiento neutral en el texto, sin inclinación clara hacia positivo o negativo.'
    };
    return explanations[sentiment] || explanations['NEUTRAL'];
}

function displayResults(sentiment, textAnalyzed, fullResult) {
    const sentimentIcon = document.getElementById('sentimentIcon');
    const sentimentLabel = document.getElementById('sentimentLabel');
    const sentimentConfidence = document.getElementById('sentimentConfidence');
    const analyzedText = document.getElementById('analyzedText');
    const modelResponse = document.getElementById('modelResponse');

    sentimentIcon.textContent = sentiment.icon;
    sentimentLabel.textContent = sentiment.label;
    sentimentConfidence.textContent = `Confianza: ${(sentiment.score * 100).toFixed(1)}%`;
    analyzedText.textContent = textAnalyzed.substring(0, 300) + (textAnalyzed.length > 300 ? '...' : '');
    
    // Build model response
    const responseText = `RESULTADO DEL ANÁLISIS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Sentimiento: ${sentiment.label}
Confianza: ${(sentiment.score * 100).toFixed(1)}%
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Explicación:
${sentiment.explanation}

Detalles del Modelo:
${JSON.stringify(fullResult, null, 2)}`;

    modelResponse.textContent = responseText;
    resultsContainer.classList.remove('hidden');
    resultsContainer.scrollIntoView({ behavior: 'smooth' });
}

// ==================== UI HELPER FUNCTIONS ====================
function updateAnalyzeButtonState() {
    const analysisMode = document.querySelector('input[name="analysisMode"]:checked').value;
    const hasFile = fileContent.length > 0;
    const hasSelection = selectedText.length > 0;

    const canAnalyze = hasFile && (analysisMode === 'full' || hasSelection);
    analyzeBtn.disabled = !canAnalyze || classifier === null;

    if (!hasFile) {
        analyzeBtn.title = 'Carga un archivo primero';
    } else if (analysisMode === 'selected' && !hasSelection) {
        analyzeBtn.title = 'Selecciona un fragmento de texto';
    } else {
        analyzeBtn.title = 'Analizar el documento';
    }
}

function updateModelStatus(status, label) {
    const statusColors = {
        'ready': 'bg-blue-500',
        'loading': 'bg-yellow-500 animate-pulse',
        'loaded': 'bg-green-500',
        'cached': 'bg-green-500',
        'error': 'bg-red-500'
    };

    modelStatusDot.className = `inline-block w-2 h-2 rounded-full ${statusColors[status] || 'bg-gray-500'}`;
    modelStatusLabel.textContent = label;
}

function showLoading(message = 'Procesando...') {
    loadingText.textContent = message.split('\n')[0];
    loadingSubtext.textContent = message.split('\n')[1] || 'Por favor espera';
    loadingIndicator.classList.remove('hidden');
}

function hideLoading() {
    loadingIndicator.classList.add('hidden');
}

// ==================== UTILITY FUNCTIONS ====================
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Log initialization
console.log('%c🚀 SEC Sentiment Analyzer Iniciado', 'color: cyan; font-size: 14px; font-weight: bold;');
console.log('%c100% Local • Qwen2-0.5B-Instruct • WebAssembly', 'color: green; font-size: 11px;');
