/**
 * Sistema de Consulta de Valuación de Inmuebles
 * Frontend JavaScript con mejoras UX
 */

// URL de la API de Google Apps Script
const API_URL = 'https://script.google.com/macros/s/AKfycbyulN4AZKanQhckjAvMtl-9q6O4jr6dCBsj4vx05tWS1llpiptxIpQTKC4LtWJ-lTRd/exec';

// Configuración
const HISTORIAL_MAX = 10;
const STORAGE_KEY = 'valuacion_historial';

// Elementos del DOM
let searchForm, searchBtn, matriculaInput, resultsSection, errorSection;
let segmentInputs = [];

// Inicialización
document.addEventListener('DOMContentLoaded', () => {
    // Cachear elementos
    searchForm = document.getElementById('searchForm');
    searchBtn = document.getElementById('searchBtn');
    matriculaInput = document.getElementById('matricula');
    resultsSection = document.getElementById('results');
    errorSection = document.getElementById('errorSection');

    // Cachear inputs de segmentos
    segmentInputs = [
        document.getElementById('seg1'),
        document.getElementById('seg2'),
        document.getElementById('seg3'),
        document.getElementById('seg4'),
        document.getElementById('seg5')
    ].filter(Boolean);

    // Event Listeners
    searchForm.addEventListener('submit', handleSearch);

    // Configurar inputs segmentados
    segmentInputs.forEach((input, index) => {
        input.addEventListener('input', (e) => handleSegmentInput(e, index));
        input.addEventListener('keydown', (e) => handleSegmentKeydown(e, index));
        input.addEventListener('paste', handlePaste);
    });

    // Atajos de teclado globales
    document.addEventListener('keydown', handleGlobalKeyboard);

    // Inicializar tema
    initTheme();

    // Crear contenedor de toast
    createToastContainer();
});

/**
 * Maneja el input en cada segmento - auto-avanza al siguiente campo
 */
function handleSegmentInput(e, index) {
    const input = e.target;
    let value = input.value.toUpperCase();

    // Limpiar caracteres no válidos
    if (index < 4) {
        value = value.replace(/[^0-9]/g, '');
    } else {
        value = value.replace(/[^A-Z0-9]/g, '');
    }
    input.value = value;

    // Marcar como lleno si tiene el máximo de caracteres
    if (value.length >= parseInt(input.maxLength)) {
        input.classList.add('filled');
        // Auto-avanzar al siguiente campo
        if (index < segmentInputs.length - 1) {
            segmentInputs[index + 1].focus();
            segmentInputs[index + 1].select();
        }
    } else {
        input.classList.remove('filled');
    }

    // Actualizar el campo oculto con la matrícula completa
    actualizarMatriculaCompleta();
}

/**
 * Maneja teclas especiales en segmentos (Backspace, flechas)
 */
function handleSegmentKeydown(e, index) {
    const input = e.target;

    // Backspace en campo vacío -> ir al anterior
    if (e.key === 'Backspace' && input.value === '' && index > 0) {
        e.preventDefault();
        segmentInputs[index - 1].focus();
        segmentInputs[index - 1].select();
    }

    // Flecha izquierda al inicio -> ir al anterior
    if (e.key === 'ArrowLeft' && input.selectionStart === 0 && index > 0) {
        e.preventDefault();
        segmentInputs[index - 1].focus();
    }

    // Flecha derecha al final -> ir al siguiente
    if (e.key === 'ArrowRight' && input.selectionStart === input.value.length && index < segmentInputs.length - 1) {
        e.preventDefault();
        segmentInputs[index + 1].focus();
    }

    // Enter -> submit
    if (e.key === 'Enter') {
        e.preventDefault();
        searchForm.dispatchEvent(new Event('submit'));
    }
}

/**
 * Maneja el pegado de una matrícula completa
 */
function handlePaste(e) {
    const pastedText = (e.clipboardData || window.clipboardData).getData('text');

    // Verificar si parece una matrícula completa (tiene guiones)
    if (pastedText.includes('-')) {
        e.preventDefault();

        const parts = pastedText.toUpperCase().split('-');
        segmentInputs.forEach((input, index) => {
            if (parts[index]) {
                input.value = parts[index].substring(0, input.maxLength);
                if (input.value.length >= parseInt(input.maxLength)) {
                    input.classList.add('filled');
                }
            }
        });

        actualizarMatriculaCompleta();

        // Enfocar el último campo
        segmentInputs[segmentInputs.length - 1].focus();
    }
}

/**
 * Actualiza el campo oculto con la matrícula completa
 */
function actualizarMatriculaCompleta() {
    const parts = segmentInputs.map(input => input.value.toUpperCase().trim());
    const matriculaCompleta = parts.join('-');
    matriculaInput.value = matriculaCompleta;
}

/**
 * Rellena los segmentos desde una matrícula completa (para historial)
 */
function rellenarSegmentos(matricula) {
    const parts = matricula.split('-');
    segmentInputs.forEach((input, index) => {
        if (parts[index]) {
            input.value = parts[index];
            input.classList.add('filled');
        } else {
            input.value = '';
            input.classList.remove('filled');
        }
    });
    actualizarMatriculaCompleta();
}

/**
 * Maneja atajos de teclado globales
 */
function handleGlobalKeyboard(e) {
    // Escape para limpiar
    if (e.key === 'Escape') {
        limpiarResultados();
        limpiarSegmentos();
        if (segmentInputs.length > 0) {
            segmentInputs[0].focus();
        }
    }

    // Ctrl+K o Cmd+K para enfocar búsqueda
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (segmentInputs.length > 0) {
            segmentInputs[0].focus();
            segmentInputs[0].select();
        }
    }
}

/**
 * Limpia todos los campos de segmento
 */
function limpiarSegmentos() {
    segmentInputs.forEach(input => {
        input.value = '';
        input.classList.remove('filled');
    });
    matriculaInput.value = '';
}

/**
 * Maneja teclado en el input
 */
function handleKeyboard(e) {
    const dropdown = document.getElementById('historialDropdown');
    if (!dropdown || dropdown.classList.contains('hidden')) return;

    const items = dropdown.querySelectorAll('.historial-item');
    const activeItem = dropdown.querySelector('.historial-item.active');
    let activeIndex = Array.from(items).indexOf(activeItem);

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (activeIndex < items.length - 1) {
            items[activeIndex]?.classList.remove('active');
            items[activeIndex + 1]?.classList.add('active');
        }
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (activeIndex > 0) {
            items[activeIndex]?.classList.remove('active');
            items[activeIndex - 1]?.classList.add('active');
        }
    } else if (e.key === 'Enter' && activeItem) {
        e.preventDefault();
        matriculaInput.value = activeItem.dataset.matricula;
        ocultarHistorial();
        searchForm.dispatchEvent(new Event('submit'));
    }
}

/**
 * Formatea la matrícula mientras se escribe
 */
function formatMatricula(e) {
    let value = e.target.value.toUpperCase();
    value = value.replace(/[^A-Z0-9-]/g, '');
    e.target.value = value;
}

/**
 * Maneja la búsqueda de la matrícula
 */
async function handleSearch(e) {
    e.preventDefault();
    ocultarHistorial();

    const matricula = matriculaInput.value.trim().toUpperCase();

    if (!matricula) {
        mostrarError('Por favor, ingrese una matrícula catastral.');
        showToast('Ingrese una matrícula', 'warning');
        return;
    }

    setLoading(true);
    limpiarResultados();

    try {
        const resultado = await consultarAPI(matricula);

        if (resultado.success) {
            mostrarResultados(resultado);
            guardarEnHistorial(matricula, resultado);
            showToast('Consulta exitosa', 'success');
        } else {
            mostrarError(resultado.error);
            showToast('Matrícula no encontrada', 'error');
        }
    } catch (error) {
        console.error('Error en la consulta:', error);
        mostrarError('Error de conexión. Por favor, intente nuevamente.');
        showToast('Error de conexión', 'error');
    } finally {
        setLoading(false);
    }
}

/**
 * Consulta la API de Google Apps Script
 */
async function consultarAPI(matricula) {
    const url = `${API_URL}?action=buscar&matricula=${encodeURIComponent(matricula)}`;

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error('Error en la respuesta del servidor');
    }

    return await response.json();
}

/**
 * Muestra los resultados de la consulta
 */
function mostrarResultados(data) {
    const { inmueble, calculo, analisisBaldio, timestamp } = data;

    errorSection.classList.add('hidden');
    resultsSection.classList.remove('hidden');

    // Datos del inmueble
    document.getElementById('matriculaResult').textContent = inmueble.matricula;
    document.getElementById('propietario').textContent = inmueble.propietario;
    document.getElementById('tipoParcela').textContent = inmueble.tipoParcelaDescripcion;
    document.getElementById('superficie').textContent = formatearSuperficie(inmueble.superficie);
    document.getElementById('valuacionFiscal').textContent = formatearMoneda(inmueble.valuacionFiscal);

    // Detalles del cálculo
    document.getElementById('categoriaSuperficie').textContent = calculo.categoriaSuperficie;

    const tramoHasta = calculo.tramo.hasta === 'EN ADELANTE'
        ? 'En adelante'
        : formatearMoneda(calculo.tramo.hasta);

    document.getElementById('tramoInfo').innerHTML = `
        <strong>Desde:</strong> ${formatearMoneda(calculo.tramo.desde)}<br>
        <strong>Hasta:</strong> ${tramoHasta}<br>
        <strong>Alícuota:</strong> ${calculo.tramo.alicuotaPorcentaje}
    `;

    document.getElementById('formula').textContent = calculo.formula;
    document.getElementById('montoMinimo').textContent = formatearMoneda(calculo.montoMinimo);
    document.getElementById('montoMaximo').textContent = formatearMoneda(calculo.montoMaximo);
    document.getElementById('valuacionCalculada').textContent = formatearMoneda(calculo.valuacionAnual);

    // Barra de progreso del tramo
    actualizarBarraProgreso(calculo);

    // Información de ajuste
    const ajusteInfo = document.getElementById('ajusteInfo');
    switch (calculo.ajuste) {
        case 'AJUSTADO_MINIMO':
            ajusteInfo.innerHTML = '⬆️ Se aplicó el <strong>monto mínimo</strong> porque el cálculo era inferior al límite.';
            ajusteInfo.className = 'ajuste-info warning';
            break;
        case 'AJUSTADO_MAXIMO':
            ajusteInfo.innerHTML = '⬇️ Se aplicó el <strong>monto máximo</strong> porque el cálculo excedía el límite.';
            ajusteInfo.className = 'ajuste-info warning';
            break;
        case 'TOPE_MAXIMO':
            ajusteInfo.innerHTML = '⬇️ Se aplicó el <strong>tope general</strong> de ' + formatearMoneda(calculo.topeGeneral);
            ajusteInfo.className = 'ajuste-info warning';
            break;
        default:
            ajusteInfo.innerHTML = '✓ El valor calculado está dentro de los límites del tramo.';
            ajusteInfo.className = 'ajuste-info';
    }

    // Análisis de baldíos
    const baldioCard = document.getElementById('baldioCard');
    if (analisisBaldio.esBaldio) {
        baldioCard.classList.remove('hidden');

        const recargoBadge = document.getElementById('recargoBadge');
        if (analisisBaldio.aplicaRecargo) {
            recargoBadge.textContent = 'RECARGO 100%';
            recargoBadge.className = 'recargo-badge aplica';
        } else {
            recargoBadge.textContent = 'SIN RECARGO';
            recargoBadge.className = 'recargo-badge no-aplica';
        }

        document.getElementById('tipoPersona').textContent =
            analisisBaldio.esPersonaJuridica ? 'Persona Jurídica' : 'Persona Humana';
        document.getElementById('cantidadBaldios').textContent = analisisBaldio.cantidadBaldiosPropietario;
        document.getElementById('motivoRecargo').textContent = analisisBaldio.motivoRecargo;
    } else {
        baldioCard.classList.add('hidden');
    }

    // Resultado final
    document.getElementById('impuestoTrimestral').textContent = formatearMoneda(calculo.impuestoTrimestral);
    document.getElementById('consultaTime').textContent = `Consulta realizada: ${formatearFecha(timestamp)}`;

    // Scroll suave a los resultados
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Actualiza la barra de progreso del tramo
 */
function actualizarBarraProgreso(calculo) {
    const container = document.getElementById('progressContainer');
    if (!container) return;

    const min = calculo.montoMinimo;
    const max = calculo.montoMaximo;
    const calc = calculo.valuacionAnual;
    const final = calculo.valuacionFinal;

    // Calcular porcentaje
    let porcentaje;
    if (calc <= min) {
        porcentaje = 0;
    } else if (calc >= max) {
        porcentaje = 100;
    } else {
        porcentaje = ((calc - min) / (max - min)) * 100;
    }

    container.innerHTML = `
        <div class="progress-bar">
            <div class="progress-fill" style="width: ${porcentaje}%"></div>
            <div class="progress-marker" style="left: ${porcentaje}%">
                <div class="progress-tooltip">${formatearMoneda(calc)}</div>
            </div>
        </div>
        <div class="progress-labels">
            <span>Mín: ${formatearMoneda(min)}</span>
            <span>Máx: ${formatearMoneda(max)}</span>
        </div>
    `;
}

/**
 * Muestra un mensaje de error
 */
function mostrarError(mensaje) {
    resultsSection.classList.add('hidden');
    errorSection.classList.remove('hidden');
    document.getElementById('errorMessage').textContent = mensaje;
}

/**
 * Limpia los resultados y errores
 */
function limpiarResultados() {
    resultsSection.classList.add('hidden');
    errorSection.classList.add('hidden');
}

/**
 * Establece el estado de carga del botón
 */
function setLoading(loading) {
    if (loading) {
        searchBtn.classList.add('loading');
        searchBtn.disabled = true;
    } else {
        searchBtn.classList.remove('loading');
        searchBtn.disabled = false;
    }
}

// ========================================
// HISTORIAL
// ========================================

function createHistorialDropdown() {
    const wrapper = document.querySelector('.input-wrapper');
    if (!wrapper) return;

    const dropdown = document.createElement('div');
    dropdown.id = 'historialDropdown';
    dropdown.className = 'historial-dropdown hidden';
    wrapper.appendChild(dropdown);

    // Cerrar al hacer clic fuera
    document.addEventListener('click', (e) => {
        if (!wrapper.contains(e.target)) {
            ocultarHistorial();
        }
    });
}

function mostrarHistorial() {
    const historial = obtenerHistorial();
    if (historial.length === 0) return;

    const dropdown = document.getElementById('historialDropdown');
    if (!dropdown) return;

    dropdown.innerHTML = `
        <div class="historial-header">
            <span>Búsquedas recientes</span>
            <button class="historial-clear" onclick="limpiarHistorial(event)">Limpiar</button>
        </div>
        ${historial.map((item, index) => `
            <div class="historial-item ${index === 0 ? 'active' : ''}" 
                 data-matricula="${item.matricula}"
                 onclick="seleccionarHistorial('${item.matricula}')">
                <div class="historial-matricula">${item.matricula}</div>
                <div class="historial-info">${item.propietario || ''} • ${formatearMoneda(item.valuacion || 0)}</div>
            </div>
        `).join('')}
    `;

    dropdown.classList.remove('hidden');
}

function ocultarHistorial() {
    const dropdown = document.getElementById('historialDropdown');
    if (dropdown) dropdown.classList.add('hidden');
}

function seleccionarHistorial(matricula) {
    matriculaInput.value = matricula;
    ocultarHistorial();
    searchForm.dispatchEvent(new Event('submit'));
}

function guardarEnHistorial(matricula, resultado) {
    const historial = obtenerHistorial();

    // Remover si ya existe
    const index = historial.findIndex(h => h.matricula === matricula);
    if (index > -1) historial.splice(index, 1);

    // Agregar al principio
    historial.unshift({
        matricula: matricula,
        propietario: resultado.inmueble?.propietario || '',
        valuacion: resultado.calculo?.impuestoTrimestral || 0,
        timestamp: new Date().toISOString()
    });

    // Limitar cantidad
    while (historial.length > HISTORIAL_MAX) {
        historial.pop();
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(historial));
}

function obtenerHistorial() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
        return [];
    }
}

function limpiarHistorial(e) {
    e.stopPropagation();
    localStorage.removeItem(STORAGE_KEY);
    ocultarHistorial();
    showToast('Historial limpiado', 'success');
}

// ========================================
// TEMA CLARO/OSCURO
// ========================================

function initTheme() {
    const saved = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');

    document.documentElement.setAttribute('data-theme', theme);

    // Agregar toggle de tema al header
    const header = document.querySelector('.header');
    if (header) {
        const toggle = document.createElement('button');
        toggle.className = 'theme-toggle';
        toggle.innerHTML = theme === 'dark' ? '☀️' : '🌙';
        toggle.title = 'Cambiar tema';
        toggle.onclick = toggleTheme;
        header.appendChild(toggle);
    }
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';

    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);

    const toggle = document.querySelector('.theme-toggle');
    if (toggle) toggle.innerHTML = next === 'dark' ? '☀️' : '🌙';

    showToast(`Tema ${next === 'dark' ? 'oscuro' : 'claro'} activado`, 'success');
}

// ========================================
// COPIAR Y COMPARTIR
// ========================================

function copiarResultado() {
    const matricula = document.getElementById('matriculaResult')?.textContent || '';
    const propietario = document.getElementById('propietario')?.textContent || '';
    const valuacion = document.getElementById('impuestoTrimestral')?.textContent || '';

    const texto = `📋 VALUACIÓN INMUEBLE 2026
━━━━━━━━━━━━━━━━━━━
📍 Matrícula: ${matricula}
👤 Propietario: ${propietario}
💰 Tasa Trimestral: ${valuacion}
━━━━━━━━━━━━━━━━━━━`;

    navigator.clipboard.writeText(texto).then(() => {
        showToast('Copiado al portapapeles', 'success');
    }).catch(() => {
        showToast('Error al copiar', 'error');
    });
}

function compartirWhatsApp() {
    const matricula = document.getElementById('matriculaResult')?.textContent || '';
    const propietario = document.getElementById('propietario')?.textContent || '';
    const valuacion = document.getElementById('impuestoTrimestral')?.textContent || '';

    const texto = `📋 *VALUACIÓN INMUEBLE 2026*
📍 Matrícula: ${matricula}
👤 Propietario: ${propietario}
💰 Tasa Trimestral: ${valuacion}`;

    const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(url, '_blank');
}

/**
 * Genera y descarga un PDF con la valuación
 */
function descargarPDF() {
    // Animar el botón
    const btnPDF = document.querySelector('.btn-pdf');
    if (btnPDF) {
        btnPDF.classList.add('loading');
        btnPDF.innerHTML = '<span class="btn-spinner"></span> Generando...';
    }

    const matricula = document.getElementById('matriculaResult')?.textContent || '';
    const propietario = document.getElementById('propietario')?.textContent || '';
    const tipoParcela = document.getElementById('tipoParcela')?.textContent || '';
    const superficie = document.getElementById('superficie')?.textContent || '';
    const valuacionFiscal = document.getElementById('valuacionFiscal')?.textContent || '';
    const impuestoTrimestral = document.getElementById('impuestoTrimestral')?.textContent || '';
    const consultaTime = document.getElementById('consultaTime')?.textContent || '';

    // Crear contenido HTML para el PDF
    const contenidoPDF = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Valuación Inmueble - ${matricula}</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
            font-family: 'Segoe UI', Arial, sans-serif; 
            padding: 40px; 
            color: #333;
            background: white;
        }
        .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 3px solid #3B82F6;
            padding-bottom: 20px;
            margin-bottom: 30px;
        }
        .logo-container {
            display: flex;
            align-items: center;
            gap: 15px;
        }
        .logo { height: 80px; }
        .header-text h1 { 
            font-size: 22px; 
            color: #1E40AF;
            margin-bottom: 5px;
        }
        .header-text p { 
            font-size: 12px; 
            color: #666; 
        }
        .title {
            text-align: center;
            margin-bottom: 30px;
        }
        .title h2 {
            font-size: 24px;
            color: #1E40AF;
            margin-bottom: 5px;
        }
        .title p {
            font-size: 14px;
            color: #666;
        }
        .section {
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            border-radius: 8px;
            padding: 20px;
            margin-bottom: 20px;
        }
        .section-title {
            font-size: 14px;
            font-weight: 600;
            color: #64748B;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 15px;
            border-bottom: 1px solid #E2E8F0;
            padding-bottom: 10px;
        }
        .grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
        }
        .field {
            margin-bottom: 10px;
        }
        .field-label {
            font-size: 11px;
            color: #94A3B8;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 4px;
        }
        .field-value {
            font-size: 16px;
            font-weight: 500;
            color: #1E293B;
        }
        .field-value.highlight {
            color: #3B82F6;
            font-weight: 700;
        }
        .result-box {
            background: #F8FAFC;
            color: #1E293B;
            border: 2px solid #1E293B;
            border-radius: 8px;
            padding: 25px;
            text-align: center;
            margin: 30px 0;
        }
        .result-label {
            font-size: 14px;
            color: #475569;
            font-weight: 600;
            text-transform: uppercase;
            margin-bottom: 5px;
        }
        .result-amount {
            font-size: 42px;
            font-weight: 800;
            color: #1E40AF;
        }
        .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #E2E8F0;
            font-size: 11px;
            color: #94A3B8;
            text-align: center;
        }
        .footer p { margin-bottom: 5px; }
        @media print {
            body { padding: 20px; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="logo-container">
            <img src="logo-municipio.png" alt="Logo Municipalidad" class="logo">
            <div class="header-text">
                <h1>Municipalidad de Fray Mamerto Esquiú</h1>
                <p>Provincia de Catamarca - República Argentina</p>
            </div>
        </div>
    </div>
    
    <div class="title">
        <h2>Consulta de Valuación de Inmueble</h2>
        <p>Tasa de Barrido, Limpieza e Higiene Urbana - Año 2026</p>
    </div>
    
    <div class="section">
        <div class="section-title">Datos del Inmueble</div>
        <div class="grid">
            <div class="field">
                <div class="field-label">Matrícula Catastral</div>
                <div class="field-value highlight">${matricula}</div>
            </div>
            <div class="field">
                <div class="field-label">Tipo de Parcela</div>
                <div class="field-value">${tipoParcela}</div>
            </div>
            <div class="field">
                <div class="field-label">Propietario</div>
                <div class="field-value">${propietario}</div>
            </div>
            <div class="field">
                <div class="field-label">Superficie del Terreno</div>
                <div class="field-value">${superficie}</div>
            </div>
        </div>
    </div>
    
    <div class="section">
        <div class="section-title">Valuación Fiscal</div>
        <div class="field">
            <div class="field-label">Valuación Fiscal del Inmueble según RS-2026-00000548-MUNIFMESQ-INT</div>
            <div class="field-value highlight" style="font-size: 20px;">${valuacionFiscal}</div>
        </div>
        <p style="font-size: 10px; color: #64748B; margin-top: 10px; line-height: 1.4;">
            Ordenanza Impositiva 2026 ACTA-2025-00058226-MUNIFMESQ-HCD<br>
            Código Tributario 2024 ACTA-2023-00068397-MUNIFMESQ-HCD
        </p>
    </div>
    
    <div class="result-box">
        <div class="result-label">Tasa Trimestral a Pagar</div>
        <div class="result-amount">${impuestoTrimestral}</div>
    </div>
    
    <div class="footer">
        <p><strong>Documento generado electrónicamente</strong></p>
        <p>${consultaTime}</p>
        <p>Este documento es meramente informativo y no constituye un título de crédito.</p>
        <p>Municipalidad de Fray Mamerto Esquiú - Sistema de Valuación de Inmuebles 2026</p>
    </div>
</body>
</html>`;

    // Crear ventana de impresión
    const ventana = window.open('', '_blank');
    ventana.document.write(contenidoPDF);
    ventana.document.close();

    // Esperar a que cargue el logo y luego imprimir
    ventana.onload = () => {
        setTimeout(() => {
            ventana.print();
            // Restaurar el botón
            restaurarBotonPDF();
        }, 500);
    };

    // Restaurar el botón después de un tiempo por si el usuario cancela
    setTimeout(restaurarBotonPDF, 3000);

    showToast('Preparando PDF...', 'info');
}

/**
 * Restaura el botón PDF a su estado original
 */
function restaurarBotonPDF() {
    const btnPDF = document.querySelector('.btn-pdf');
    if (btnPDF && btnPDF.classList.contains('loading')) {
        btnPDF.classList.remove('loading');
        btnPDF.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="12" y1="18" x2="12" y2="12"></line>
                <polyline points="9 15 12 18 15 15"></polyline>
            </svg>
            PDF
        `;
    }
}

// ========================================
// TOAST NOTIFICATIONS
// ========================================

function createToastContainer() {
    if (document.getElementById('toastContainer')) return;

    const container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const icons = {
        success: '✓',
        error: '✕',
        warning: '⚠',
        info: 'ℹ'
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${icons[type]}</span>
        <span class="toast-message">${message}</span>
    `;

    container.appendChild(toast);

    // Animación de entrada
    setTimeout(() => toast.classList.add('show'), 10);

    // Auto-remover
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ========================================
// FORMATEO
// ========================================

function formatearMoneda(valor) {
    return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(valor);
}

function formatearSuperficie(metros) {
    return new Intl.NumberFormat('es-AR').format(metros) + ' m²';
}

function formatearFecha(isoString) {
    const fecha = new Date(isoString);
    return fecha.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}
