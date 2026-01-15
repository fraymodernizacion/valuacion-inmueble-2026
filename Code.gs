/**
 * Sistema de Consulta de Valuación de Inmuebles
 * Google Apps Script - Backend API
 * 
 * Instrucciones de despliegue:
 * 1. Abrir el Google Sheets
 * 2. Extensiones > Apps Script
 * 3. Pegar este código
 * 4. Implementar > Nueva implementación > Aplicación web
 * 5. Ejecutar como: Yo | Acceso: Cualquier persona
 */

// Configuración
const SPREADSHEET_ID = '1W3i9tJPtnWTGGccj018-ckAz13ykrz0A-EtnTCmY7HQ';
const HOJA_DATOS = 'valuacion2026';
const HOJA_LOG = 'LogConsultas';

// Tramos de valuación para inmuebles de 240 a 10,000 m²
const TRAMOS_PEQUENOS = [
  { desde: 0, hasta: 14000000, alicuota: 0.0115, minimo: 55000, maximo: 161000, minimoRecargo: 110000, maximoRecargo: 322000 },
  { desde: 14000000.01, hasta: 36000000, alicuota: 0.012, minimo: 168000, maximo: 432000, minimoRecargo: 336000, maximoRecargo: 864000 },
  { desde: 36000000.01, hasta: 56000000, alicuota: 0.0125, minimo: 450000, maximo: 700000, minimoRecargo: 900000, maximoRecargo: 1400000 },
  { desde: 56000000.01, hasta: Infinity, alicuota: 0.013, minimo: 728000, maximo: 1200000, minimoRecargo: 1456000, maximoRecargo: 2400000 }
];
const TOPE_PEQUENOS = 1200000;
const TOPE_PEQUENOS_RECARGO = 2400000;

// Tramos de valuación para inmuebles de más de 10,000 m²
const TRAMOS_GRANDES = [
  { desde: 0, hasta: 14000000, alicuota: 0.013, minimo: 80000, maximo: 182000 },
  { desde: 14000000.01, hasta: 36000000, alicuota: 0.0135, minimo: 189000, maximo: 486000 },
  { desde: 36000000.01, hasta: 56000000, alicuota: 0.014, minimo: 504000, maximo: 784000 },
  { desde: 56000000.01, hasta: Infinity, alicuota: 0.0145, minimo: 812000, maximo: 1500000 }
];
const TOPE_GRANDES = 1500000;

// Tipos de parcela baldía
const TIPOS_BALDIOS = [2, 4]; // 2: Urbana Baldía, 4: Suburbana Baldía

// Tipificación de parcelas
const TIPOS_PARCELA = {
  1: 'Urbana Edificada',
  2: 'Urbana Baldía',
  3: 'Suburbana Edificada',
  4: 'Suburbana Baldía',
  5: 'Propiedad Horizontal',
  6: 'Subrural',
  7: 'Rural',
  8: 'Campo Comunero'
};

/**
 * Punto de entrada para peticiones GET
 */
function doGet(e) {
  const params = e.parameter;
  
  // Configurar CORS
  const output = ContentService.createTextOutput();
  output.setMimeType(ContentService.MimeType.JSON);
  
  try {
    if (params.action === 'buscar' && params.matricula) {
      const resultado = buscarPorMatricula(params.matricula.trim().toUpperCase());
      output.setContent(JSON.stringify(resultado));
    } else {
      output.setContent(JSON.stringify({
        success: false,
        error: 'Acción no válida. Use ?action=buscar&matricula=XX-XX-XX-XXXX-XXXX'
      }));
    }
  } catch (error) {
    output.setContent(JSON.stringify({
      success: false,
      error: error.message
    }));
  }
  
  return output;
}

/**
 * Busca un inmueble por matrícula catastral
 */
function buscarPorMatricula(matricula) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const hoja = ss.getSheetByName(HOJA_DATOS);
  
  if (!hoja) {
    throw new Error('No se encontró la hoja ' + HOJA_DATOS);
  }
  
  const datos = hoja.getDataRange().getValues();
  const headers = datos[0];
  
  // Buscar la fila con la matrícula
  let inmueble = null;
  let filaEncontrada = -1;
  
  for (let i = 1; i < datos.length; i++) {
    const matriculaFila = String(datos[i][0]).trim().toUpperCase();
    if (matriculaFila === matricula) {
      inmueble = {
        matricula: datos[i][0],
        tipoParcela: parseInt(datos[i][1]),
        tipoParcelaDescripcion: TIPOS_PARCELA[parseInt(datos[i][1])] || 'Desconocido',
        superficie: parseFloat(datos[i][2]) || 0,
        valuacionFiscal: parseValuacion(datos[i][3]),
        propietario: String(datos[i][4]).trim()
      };
      filaEncontrada = i;
      break;
    }
  }
  
  if (!inmueble) {
    registrarConsulta(matricula, null, 'NO_ENCONTRADO');
    return {
      success: false,
      error: 'Matrícula no encontrada: ' + matricula
    };
  }
  
  // Verificar si es baldío y contar baldíos del propietario
  const esBaldio = TIPOS_BALDIOS.includes(inmueble.tipoParcela);
  let cantidadBaldios = 0;
  
  if (esBaldio) {
    cantidadBaldios = contarBaldiosPropietario(datos, inmueble.propietario);
  }
  
  // Verificar si es persona jurídica
  const esJuridica = esPersonaJuridica(inmueble.propietario);
  
  // Determinar si aplica recargo
  const aplicaRecargoBaldio = determinarRecargo(esBaldio, esJuridica, cantidadBaldios);
  
  // Calcular valuación
  const calculo = calcularValuacion(
    inmueble.valuacionFiscal,
    inmueble.superficie,
    aplicaRecargoBaldio
  );
  
  const resultado = {
    success: true,
    inmueble: inmueble,
    calculo: calculo,
    analisisBaldio: {
      esBaldio: esBaldio,
      esPersonaJuridica: esJuridica,
      cantidadBaldiosPropietario: cantidadBaldios,
      aplicaRecargo: aplicaRecargoBaldio,
      motivoRecargo: obtenerMotivoRecargo(esBaldio, esJuridica, cantidadBaldios, aplicaRecargoBaldio)
    },
    timestamp: new Date().toISOString()
  };
  
  // Registrar consulta
  registrarConsulta(matricula, resultado, 'OK');
  
  return resultado;
}

/**
 * Parsea el valor de valuación fiscal (puede venir como string con $ o como número)
 */
function parseValuacion(valor) {
  if (typeof valor === 'number') return valor;
  if (!valor) return 0;
  
  // Remover símbolos de moneda y espacios
  const limpio = String(valor)
    .replace(/[$\s]/g, '')
    .replace(/\./g, '') // Remover puntos de miles
    .replace(',', '.'); // Cambiar coma decimal por punto
  
  return parseFloat(limpio) || 0;
}

/**
 * Verifica si el propietario es persona jurídica
 */
function esPersonaJuridica(nombre) {
  if (!nombre) return false;
  const nombreUpper = nombre.toUpperCase();
  
  // Buscar S.R.L., SRL, S.A., SA
  const patronesJuridicos = [
    /\bS\.?R\.?L\.?\b/,
    /\bS\.?A\.?\b/,
    /\bSOCIEDAD\b/,
    /\bFUNDACION\b/,
    /\bASSOCIACION\b/,
    /\bCOOPERATIVA\b/,
    /\bMUNICIPALIDAD\b/,
    /\bPROVINCIA\b/,
    /\bESTADO\b/
  ];
  
  return patronesJuridicos.some(patron => patron.test(nombreUpper));
}

/**
 * Cuenta la cantidad de baldíos de un propietario
 */
function contarBaldiosPropietario(datos, propietario) {
  if (!propietario) return 0;
  
  // Normalizar: mayúsculas, sin espacios múltiples, sin espacios al inicio/fin
  const propietarioNormalizado = normalizarNombre(propietario);
  let cantidad = 0;
  
  for (let i = 1; i < datos.length; i++) {
    const nombreFila = normalizarNombre(String(datos[i][4] || ''));
    const tipoParcela = parseInt(datos[i][1]) || 0;
    
    if (nombreFila === propietarioNormalizado && TIPOS_BALDIOS.includes(tipoParcela)) {
      cantidad++;
    }
  }
  
  return cantidad;
}

/**
 * Normaliza un nombre para comparación
 */
function normalizarNombre(nombre) {
  if (!nombre) return '';
  return nombre
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' ')  // Múltiples espacios -> un espacio
    .replace(/[áàä]/gi, 'A')
    .replace(/[éèë]/gi, 'E')
    .replace(/[íìï]/gi, 'I')
    .replace(/[óòö]/gi, 'O')
    .replace(/[úùü]/gi, 'U')
    .replace(/ñ/gi, 'N');
}

/**
 * Determina si aplica el recargo del 100%
 */
function determinarRecargo(esBaldio, esJuridica, cantidadBaldios) {
  if (!esBaldio) return false;
  
  // Persona jurídica: recargo con 1 o más baldíos
  if (esJuridica && cantidadBaldios >= 1) return true;
  
  // Persona humana: recargo con 2 o más baldíos
  if (!esJuridica && cantidadBaldios >= 2) return true;
  
  return false;
}

/**
 * Obtiene el motivo del recargo o por qué no aplica
 */
function obtenerMotivoRecargo(esBaldio, esJuridica, cantidadBaldios, aplicaRecargo) {
  if (!esBaldio) {
    return 'No es parcela baldía (tipo 2 o 4)';
  }
  
  if (aplicaRecargo) {
    if (esJuridica) {
      return `Persona jurídica con ${cantidadBaldios} baldío(s) - Recargo 100%`;
    } else {
      return `Persona humana con ${cantidadBaldios} baldíos (≥2) - Recargo 100%`;
    }
  } else {
    if (esJuridica) {
      return 'Persona jurídica sin baldíos registrados';
    } else {
      return `Persona humana con ${cantidadBaldios} baldío (requiere ≥2 para recargo)`;
    }
  }
}

/**
 * Calcula la valuación del inmueble
 */
function calcularValuacion(valuacionFiscal, superficie, aplicaRecargo) {
  // Determinar qué tabla de tramos usar según la superficie
  const esGrande = superficie > 10000;
  const tramos = esGrande ? TRAMOS_GRANDES : TRAMOS_PEQUENOS;
  const tope = esGrande ? TOPE_GRANDES : (aplicaRecargo ? TOPE_PEQUENOS_RECARGO : TOPE_PEQUENOS);
  
  // Encontrar el tramo correspondiente
  let tramoAplicable = tramos[0];
  for (const tramo of tramos) {
    if (valuacionFiscal >= tramo.desde && valuacionFiscal <= tramo.hasta) {
      tramoAplicable = tramo;
      break;
    }
  }
  
  // PASO 1: Calcular valuación ANUAL base: (Valuación Fiscal × Alícuota)
  let valuacionAnual = valuacionFiscal * tramoAplicable.alicuota;
  
  // PASO 2: Aplicar recargo del 100% si corresponde (duplicar el monto)
  let valuacionConRecargo = valuacionAnual;
  if (aplicaRecargo) {
    valuacionConRecargo = valuacionAnual * 2; // Recargo del 100% = duplicar
  }
  
  // PASO 3: Determinar mínimo y máximo según si hay recargo
  let montoMinimo, montoMaximo;
  
  if (esGrande) {
    // Inmuebles grandes no tienen recargo especificado
    montoMinimo = tramoAplicable.minimo;
    montoMaximo = tramoAplicable.maximo;
  } else {
    if (aplicaRecargo) {
      montoMinimo = tramoAplicable.minimoRecargo;
      montoMaximo = tramoAplicable.maximoRecargo;
    } else {
      montoMinimo = tramoAplicable.minimo;
      montoMaximo = tramoAplicable.maximo;
    }
  }
  
  // PASO 4: Ajustar a límites mínimo y máximo
  let valuacionFinal = valuacionConRecargo;
  let ajuste = 'NORMAL';
  
  if (valuacionConRecargo < montoMinimo) {
    valuacionFinal = montoMinimo;
    ajuste = 'AJUSTADO_MINIMO';
  } else if (valuacionConRecargo > montoMaximo) {
    valuacionFinal = montoMaximo;
    ajuste = 'AJUSTADO_MAXIMO';
  }
  
  // Verificar tope general
  if (valuacionFinal > tope) {
    valuacionFinal = tope;
    ajuste = 'TOPE_MAXIMO';
  }
  
  // PASO 5: Calcular impuesto trimestral (dividir el anual por 4)
  const impuestoTrimestral = valuacionFinal / 4;
  
  return {
    categoriaSuperficie: esGrande ? 'Más de 10,000 m²' : '240 a 10,000 m²',
    tramo: {
      desde: tramoAplicable.desde,
      hasta: tramoAplicable.hasta === Infinity ? 'EN ADELANTE' : tramoAplicable.hasta,
      alicuota: tramoAplicable.alicuota,
      alicuotaPorcentaje: (tramoAplicable.alicuota * 100).toFixed(2) + '%'
    },
    montoMinimo: montoMinimo,
    montoMaximo: montoMaximo,
    topeGeneral: tope,
    valuacionAnual: Math.round(valuacionAnual * 100) / 100,
    valuacionConRecargo: Math.round(valuacionConRecargo * 100) / 100,
    valuacionFinal: Math.round(valuacionFinal * 100) / 100,
    impuestoTrimestral: Math.round(impuestoTrimestral * 100) / 100,
    ajuste: ajuste,
    aplicaRecargo: aplicaRecargo,
    formula: aplicaRecargo 
      ? `(${formatearMoneda(valuacionFiscal)} × ${(tramoAplicable.alicuota * 100).toFixed(2)}%) × 2`
      : `${formatearMoneda(valuacionFiscal)} × ${(tramoAplicable.alicuota * 100).toFixed(2)}%`
  };
}

/**
 * Formatea un número como moneda argentina
 */
function formatearMoneda(valor) {
  return '$' + valor.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Registra una consulta en el log
 */
function registrarConsulta(matricula, resultado, estado) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    let hojaLog = ss.getSheetByName(HOJA_LOG);
    
    // Crear la hoja de log si no existe
    if (!hojaLog) {
      hojaLog = ss.insertSheet(HOJA_LOG);
      hojaLog.appendRow([
        'Timestamp',
        'Matrícula',
        'Estado',
        'Propietario',
        'Tipo Parcela',
        'Valuación Fiscal',
        'Valuación Calculada',
        'Ajuste',
        'Aplica Recargo',
        'IP/User Agent'
      ]);
      
      // Formatear headers
      hojaLog.getRange(1, 1, 1, 10).setFontWeight('bold').setBackground('#4a90d9').setFontColor('white');
      hojaLog.setFrozenRows(1);
    }
    
    // Agregar registro
    const fila = [
      new Date(),
      matricula,
      estado,
      resultado?.inmueble?.propietario || '',
      resultado?.inmueble?.tipoParcelaDescripcion || '',
      resultado?.inmueble?.valuacionFiscal || '',
      resultado?.calculo?.valuacionFinal || '',
      resultado?.calculo?.ajuste || '',
      resultado?.analisisBaldio?.aplicaRecargo ? 'SÍ' : 'NO',
      'Web App'
    ];
    
    hojaLog.appendRow(fila);
    
  } catch (error) {
    console.error('Error al registrar consulta:', error);
  }
}

/**
 * Función de prueba - ejecutar desde el editor de Apps Script
 */
function testBusqueda() {
  const resultado = buscarPorMatricula('09-21-01-1722-PA00');
  console.log(JSON.stringify(resultado, null, 2));
}
