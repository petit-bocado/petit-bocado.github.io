// Panel de administración del contenido (recetas, alimentos y guías). Ver admin/README.md.
// Todo el texto se pinta como texto, nunca como HTML. Los permisos los comprueba Supabase; aquí solo se
// esconden los botones que no tocan.
// Dentro de un marco de otra web no se abre, para que nadie pueda poner botones falsos encima.
if (window.top !== window.self) throw new Error('El panel no se puede abrir dentro de otra página.');
const { createClient } = window.supabase;
// La sesión dura lo que la pestaña, y va aparte de la de la app.
const nube = createClient(window.CONFIG.url, window.CONFIG.clave, {
  auth: { storage: window.sessionStorage, storageKey: 'panel-petit-bocado', detectSessionInUrl: false },
});

const ESTADOS = {
  borrador: 'Borrador', en_revision: 'En revisión', publicado: 'Publicado', rechazado: 'Rechazado', retirado: 'Retirado', sustituido: 'Sustituido',
};
const GRUPOS = {
  verdura: 'Verdura', fruta: 'Fruta', proteina: 'Carne, pescado o huevo', legumbre: 'Legumbre', cereal: 'Cereal', lacteo: 'Lácteo', grasa: 'Grasa saludable',
};
// Los 14 alérgenos de declaración obligatoria en la UE, con los nombres que ya usa la app.
const ALERGENOS = [
  'gluten', 'leche', 'huevo', 'pescado', 'frutos secos', 'cacahuete', 'soja', 'sésamo', 'crustáceos', 'moluscos', 'apio', 'mostaza', 'sulfitos', 'altramuces',
];
const AVISO_ALERGENOS = 'Ofrécelo por la mañana, sin otros alimentos nuevos ese día, y observa durante unas horas.';

// seguridad: cambiarlo pide una confirmación aparte, porque afecta a lo que se recomienda a un bebé.
const CAMPOS = {
  receta: [
    { id: 'nombre', texto: 'Nombre' },
    { id: 'alimento', texto: 'Alimento principal', tipo: 'alimento', seguridad: true, nota: 'Es lo que se apunta en el diario al registrar la receta.' },
    { id: 'edadMin', texto: 'Edad mínima (meses)', tipo: 'numero', min: 6, max: 36, seguridad: true },
    { id: 'minutos', texto: 'Minutos', tipo: 'numero', min: 1, max: 999 },
    { id: 'formas', texto: 'Formas', tipo: 'casillas', opciones: { blw: 'BLW', triturado: 'Triturado' } },
    { id: 'alergenos', texto: 'Alérgenos', tipo: 'casillas', opciones: Object.fromEntries(ALERGENOS.map((a) => [a, a])), seguridad: true },
    { id: 'aviso', texto: 'Aviso (opcional)', tipo: 'largo', opcional: true, seguridad: true, nota: 'Si lleva alérgenos y lo dejas vacío, la app muestra el aviso general.' },
    { id: 'conservacion', texto: 'Conservación', nota: 'Con «Congelable» exacto, la app enseña el botón de congelar.' },
    { id: 'ingredientes', texto: 'Ingredientes (uno por línea)', tipo: 'lineas', seguridad: true },
    { id: 'pasos', texto: 'Pasos (uno por línea)', tipo: 'lineas' },
    { id: 'foto', texto: 'Foto', tipo: 'foto', opcional: true },
    { id: 'fotoOrigen', texto: 'De quién es la foto', opcional: true, nota: 'Quién la hizo o el enlace de donde sale. Hace falta permiso para usarla. Es público: no pongas datos privados.' },
  ],
  guia: [
    { id: 'nombre', texto: 'Título' },
    { id: 'resumen', texto: 'Resumen', tipo: 'largo' },
    { id: 'urgente', texto: 'Primeros auxilios', tipo: 'si', seguridad: true, nota: 'Va la primera, lleva el botón de llamar al 112 y se enlaza desde los avisos de atragantamiento.' },
    { id: 'texto', texto: 'Texto', tipo: 'texto', seguridad: true, nota: 'Título: «## ». Subtítulo: «### ». Lista: «- ». Pasos: «1. ». Aviso: «> ». Negrita: **así**.' },
    { id: 'fuentes', texto: 'Fuentes (una por línea)', tipo: 'lineas', nota: 'Así: Nombre | https://dirección' },
    { id: 'foto', texto: 'Foto', tipo: 'foto', opcional: true },
    { id: 'fotoOrigen', texto: 'De quién es la foto', opcional: true, nota: 'Quién la hizo o el enlace de donde sale. Hace falta permiso para usarla. Es público: no pongas datos privados.' },
  ],
  alimento: [
    { id: 'nombre', texto: 'Nombre', seguridad: true, nota: 'El diario y las recetas lo reconocen por el nombre: si lo cambias, revisa también sus recetas.' },
    { id: 'grupo', texto: 'Grupo', tipo: 'lista', opciones: GRUPOS },
    { id: 'edadMin', texto: 'Edad mínima (meses)', tipo: 'numero', min: 6, max: 36, seguridad: true },
    { id: 'hierro', texto: 'Rico en hierro', tipo: 'si', seguridad: true },
    { id: 'alergeno', texto: 'Alérgeno', tipo: 'lista', opciones: { '': 'Ninguno', ...Object.fromEntries(ALERGENOS.map((a) => [a, a])) }, opcional: true, seguridad: true },
    { id: 'aviso', texto: 'Aviso de seguridad (opcional)', tipo: 'largo', opcional: true, seguridad: true },
    { id: 'blw', texto: 'En trozos (BLW)', tipo: 'largo', seguridad: true },
    { id: 'triturado', texto: 'Triturado', tipo: 'largo', seguridad: true },
    { id: 'foto', texto: 'Foto', tipo: 'foto', opcional: true },
    { id: 'fotoOrigen', texto: 'De quién es la foto', opcional: true, nota: 'Quién la hizo o el enlace de donde sale. Hace falta permiso para usarla. Es público: no pongas datos privados.' },
  ],
};

const TIPOS = {
  receta: { pestana: 'Recetas', nueva: 'Nueva receta' },
  alimento: { pestana: 'Alimentos', nueva: 'Nuevo alimento' },
  guia: { pestana: 'Guías', nueva: 'Nueva guía' },
};
// Fotos elegidas que todavía no se han subido: ruta → { blob, url }.
const fotosNuevas = new Map();
const urlFoto = (ruta) => fotosNuevas.get(ruta)?.url ?? `${window.CONFIG.url}/storage/v1/object/public/fotos/${ruta}`;
const sinNota = (t) => t.replace(/ \((uno|una|opcional).*/, '');

const app = document.getElementById('app');
const dialogo = document.getElementById('dialogo');
const s = { yo: null, tipo: 'receta', filtro: 'todos', busca: '', elegido: null, items: [], edicion: null, ocupado: false, cambiarClave: false };

// --- Utilidades ---------------------------------------------------------------------------------------
function h(etiqueta, props, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...hijos.flat(9).filter((x) => x != null && x !== false && x !== ''));
  return el;
}
const chip = (texto, clase) => h('span', { className: `chip ${clase}` }, texto);
const boton = (texto, onclick, clase = '') => h('button', { type: 'button', className: `boton ${clase}`, onclick }, texto);
const fecha = (f) => new Date(f).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
const normalizar = (t) => t.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const aId = (t) => normalizar(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
const esAdmin = () => s.yo?.rol === 'admin';

function avisar(texto) {
  const t = h('div', { className: 'tostada' }, texto);
  document.getElementById('avisos').append(t);
  setTimeout(() => t.remove(), 5000);
}
function mensaje(error) {
  const m = error?.message ?? String(error);
  if (/Invalid login credentials/i.test(m)) return 'El email o la contraseña no son correctos.';
  if (/Invalid TOTP|mfa.*(verif|expired)|challenge.*expired/i.test(m)) return 'El código no es correcto o ha caducado. Escribe el que sale ahora en el móvil.';
  if (/token has expired|otp/i.test(m)) return 'El código no es correcto o ha caducado. Pide otro.';
  if (/different from the old/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.';
  if (/password should/i.test(m)) return 'La contraseña es demasiado corta o fácil de adivinar.';
  if (/security purposes/i.test(m)) return 'Acabamos de enviarte un correo. Espera un minuto antes de pedir otro.';
  if (/Email not confirmed/i.test(m)) return 'Falta confirmar ese email desde la app.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera un poco.';
  if (/fetch|network/i.test(m)) return 'No hay conexión con Supabase. Inténtalo de nuevo.';
  if (/JWT/i.test(m)) return 'La sesión ha caducado. Vuelve a entrar.';
  if (/row-level security|unauthorized/i.test(m)) return 'No tienes permiso para subir fotos.';
  if (/bucket not found/i.test(m)) return 'Falta aplicar la última versión de supabase/contenido.sql en Supabase.';
  if (/does not exist|schema cache/i.test(m)) return 'Falta aplicar supabase/contenido.sql en Supabase.';
  return m;
}
async function pedir(consulta) {
  const { data, error } = await consulta;
  if (error) throw error;
  return data;
}
// Una sola acción a la vez, para que un doble clic no la repita.
async function hacer(accion, hecho) {
  if (s.ocupado) return false;
  s.ocupado = true;
  try {
    await accion();
    if (hecho) avisar(hecho);
    return true;
  } catch (e) {
    avisar(mensaje(e));
    return false;
  } finally {
    s.ocupado = false;
  }
}

// Pregunta en un cuadro. Devuelve null si se cancela; si se acepta, el comentario (o '').
function preguntar({ titulo, cuerpo = [], aceptar, comentario, obligatorio, casilla, clase = 'principal' }) {
  return new Promise((resolver) => {
    const texto = comentario ? h('textarea', { required: !!obligatorio, maxLength: 1000 }) : null;
    const marca = casilla ? h('input', { type: 'checkbox', required: true }) : null;
    const formulario = h('form', {
      className: 'pila',
      onsubmit: (ev) => {
        ev.preventDefault();
        if (obligatorio && !texto.value.trim()) return texto.focus();
        respuesta = texto?.value.trim() ?? '';
        dialogo.close();
      },
    },
    h('h2', {}, titulo), cuerpo,
    texto && h('label', { className: 'campo' }, h('span', {}, comentario), texto),
    marca && h('label', { className: 'opcion' }, marca, casilla),
    h('div', { className: 'fila' }, boton('Cancelar', () => dialogo.close()), h('button', { className: `boton ${clase}` }, aceptar)));
    let respuesta = null;
    dialogo.replaceChildren(formulario);
    dialogo.addEventListener('close', () => resolver(respuesta), { once: true });
    dialogo.showModal();
  });
}

// --- Datos --------------------------------------------------------------------------------------------
async function cargar() {
  // Las sustituidas solo hacen falta en el historial.
  const [contenidos, versiones] = await Promise.all([
    pedir(nube.from('contenidos').select('*').order('orden')),
    pedir(nube.from('versiones').select('*').neq('estado', 'sustituido').order('id', { ascending: false })),
  ]);
  const porClave = new Map(contenidos.map((c) => [`${c.tipo}/${c.id}`, { ...c, versiones: [] }]));
  for (const v of versiones) porClave.get(`${v.tipo}/${v.contenido_id}`)?.versiones.push(v);
  s.items = [...porClave.values()].filter((c) => c.versiones.length).map((c) => {
    const publicada = c.versiones.find((v) => v.estado === 'publicado');
    const abierta = c.versiones.find((v) => v.estado === 'borrador' || v.estado === 'en_revision');
    const ultima = c.versiones[0];
    return { ...c, publicada, abierta, ultima, actual: abierta ?? publicada ?? ultima, rechazada: !abierta && ultima.estado === 'rechazado' ? ultima : null };
  });
}
const buscar = (tipo, id) => s.items.find((i) => i.tipo === tipo && i.id === id);
const elegido = () => (s.elegido ? buscar(s.tipo, s.elegido) : null);

const mostrar = (campo, valor) => {
  if (campo.tipo === 'si') return valor ? 'Sí' : 'No';
  if (Array.isArray(valor)) return valor.map((v) => campo.opciones?.[v] ?? v).join(campo.tipo === 'lineas' ? '\n' : ', ') || 'Ninguno';
  if (valor == null || valor === '') return '—';
  return String(campo.opciones?.[valor] ?? valor);
};
const celda = (c, valor) => h('td', {}, c.tipo === 'foto' && valor ? h('img', { className: 'mini', src: urlFoto(valor), alt: 'Foto' }) : c.tipo === 'foto' ? 'La de la app, si hay' : mostrar(c, valor));
const cambiosEntre = (tipo, antes, ahora) => CAMPOS[tipo].filter((c) => mostrar(c, antes?.[c.id]) !== mostrar(c, ahora[c.id]));

function tablaCambios(tipo, antes, ahora, campos = cambiosEntre(tipo, antes, ahora)) {
  if (!campos.length) return h('p', { className: 'nota' }, 'No hay diferencias con lo publicado.');
  return h('table', { className: 'cambios' },
    h('thead', {}, h('tr', {}, ['Campo', 'Publicado', 'Propuesto'].map((t) => h('th', {}, t)))),
    h('tbody', {}, campos.map((c) => h('tr', { className: c.seguridad ? 'seguridad' : '' },
      h('th', {}, sinNota(c.texto)), celda(c, antes[c.id]), celda(c, ahora[c.id])))));
}

// --- Entrada ------------------------------------------------------------------------------------------
// Formulario de las pantallas de entrada. Si la acción falla, se queda en él con el motivo.
function pantalla(titulo, contenido, textoBoton, accion, { aviso, pie } = {}) {
  const error = h('p', { className: 'error', role: 'alert' }, aviso);
  const enviar = h('button', { className: 'boton principal' }, textoBoton);
  app.replaceChildren(h('form', {
    className: 'entrar pila',
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (s.ocupado) return;
      s.ocupado = enviar.disabled = true;
      error.textContent = '';
      try {
        await accion();
      } catch (e) {
        error.textContent = mensaje(e);
      } finally {
        s.ocupado = enviar.disabled = false;
      }
    },
  }, h('p', { className: 'marca' }, 'Petit Bocado'), h('h1', {}, titulo), contenido, error, enviar, pie));
  app.querySelector('input')?.focus();
}
const sinFallo = async (llamada) => {
  const { data, error } = await llamada;
  if (error) throw error;
  return data;
};
const campoTexto = (texto, input) => h('label', { className: 'campo' }, h('span', {}, texto), input);
const campoCodigo = () => h('input', { required: true, inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 10 });
const cifras = (input) => input.value.replace(/\D/g, '');
function campoClave(autocomplete) {
  const clave = h('input', { id: 'clave', type: 'password', required: true, autocomplete });
  const ver = h('button', {
    type: 'button', className: 'enlace', 'aria-pressed': 'false', 'aria-label': 'Ver la contraseña',
    onclick: () => {
      const visible = clave.type === 'password';
      clave.type = visible ? 'text' : 'password';
      ver.textContent = visible ? 'Ocultar' : 'Ver';
      ver.setAttribute('aria-pressed', String(visible));
    },
  }, 'Ver');
  return { clave, campo: h('div', { className: 'campo' }, h('label', { htmlFor: 'clave' }, 'Contraseña'), h('div', { className: 'clave' }, clave, ver)) };
}
const enlace = (texto, onclick) => h('button', { type: 'button', className: 'enlace', onclick: () => { if (!s.ocupado) onclick(); } }, texto);
async function cerrar(aviso) {
  await nube.auth.signOut({ scope: 'local' });
  Object.assign(s, { yo: null, items: [], elegido: null, edicion: null, cambiarClave: false });
  pintarEntrar(aviso);
}

function pintarEntrar(aviso) {
  const email = h('input', { type: 'email', required: true, autocomplete: 'username' });
  const { clave, campo } = campoClave('current-password');
  pantalla('Panel de administración', [campoTexto('Email', email), campo], 'Entrar', async () => {
    await sinFallo(nube.auth.signInWithPassword({ email: email.value.trim(), password: clave.value }));
    await entrar();
  }, { aviso, pie: [enlace('He olvidado la contraseña', () => pintarOlvido(email.value)), h('p', { className: 'nota' }, 'Es la misma cuenta que en la app.')] });
}
function pintarOlvido(valor) {
  const email = h('input', { type: 'email', required: true, autocomplete: 'username', value: valor });
  pantalla('Cambiar la contraseña', campoTexto('Email', email), 'Enviarme un código', async () => {
    const correo = email.value.trim();
    await sinFallo(nube.auth.resetPasswordForEmail(correo));
    const codigo = campoCodigo();
    pantalla('Mira tu correo', [h('p', {}, `Si ${correo} tiene cuenta, le llegará un código.`), campoTexto('Código del correo', codigo)], 'Continuar', async () => {
      await sinFallo(nube.auth.verifyOtp({ email: correo, token: cifras(codigo), type: 'recovery' }));
      s.cambiarClave = true;
      await entrar();
    }, { pie: enlace('Volver', () => pintarEntrar()) });
  }, { pie: enlace('Volver', () => pintarEntrar()) });
}
function pintarClaveNueva() {
  const { clave, campo } = campoClave('new-password');
  clave.minLength = 8;
  pantalla('Contraseña nueva', [campo, h('p', { className: 'nota' }, 'Vale también para la app.')], 'Guardar', async () => {
    await sinFallo(nube.auth.updateUser({ password: clave.value }));
    s.cambiarClave = false;
    await entrar();
  });
}

// Segundo paso. Lo exige Supabase (mi_rol_equipo en contenido.sql): saltarse esta pantalla no sirve de nada.
function pintarCodigo(factorId) {
  const codigo = campoCodigo();
  pantalla('Segundo paso', [h('p', {}, 'Abre la app de códigos del móvil y escribe el de Petit Bocado.'), campoTexto('Código de 6 cifras', codigo)], 'Continuar', async () => {
    await sinFallo(nube.auth.mfa.challengeAndVerify({ factorId, code: cifras(codigo) }));
    await entrar();
  }, { pie: enlace('Entrar con otra cuenta', () => cerrar()) });
}
async function pintarActivar(sinTerminar) {
  // Los intentos que se quedaron a medias se quitan: solo cuenta el que se confirma con un código.
  for (const f of sinTerminar) await sinFallo(nube.auth.mfa.unenroll({ factorId: f.id }));
  const { id, totp } = await sinFallo(nube.auth.mfa.enroll({ factorType: 'totp', issuer: 'Petit Bocado', friendlyName: 'Panel' }));
  const svg = totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '');
  const codigo = campoCodigo();
  pantalla('Activa los dos pasos', [
    h('p', {}, '1. En el móvil, abre una app de códigos (por ejemplo, Google Authenticator) y escanea este dibujo.'),
    h('img', { className: 'qr', alt: 'Código QR para la app de códigos', src: `data:image/svg+xml,${encodeURIComponent(svg)}` }),
    h('p', {}, '2. Apunta esta clave en papel. Es lo que te permite recuperar los códigos si pierdes el móvil:'),
    h('p', { className: 'secreto' }, totp.secret),
    h('p', {}, '3. Escribe el código que sale en el móvil.'), campoTexto('Código de 6 cifras', codigo),
  ], 'Activar y entrar', async () => {
    await sinFallo(nube.auth.mfa.challengeAndVerify({ factorId: id, code: cifras(codigo) }));
    await entrar();
  }, { pie: [h('p', { className: 'nota' }, 'Al activarlo se cierra tu sesión en la app: vuelve a entrar con tu contraseña de siempre.'), enlace('Entrar con otra cuenta', () => cerrar())] });
}

async function entrar() {
  const { data } = await nube.auth.getSession();
  if (!data.session) return pintarEntrar();
  if (!(await pedir(nube.rpc('estoy_en_equipo')))) return cerrar('Esta cuenta no tiene acceso al panel.');
  const nivel = await sinFallo(nube.auth.mfa.getAuthenticatorAssuranceLevel());
  if (nivel.currentLevel !== 'aal2') {
    const factores = await sinFallo(nube.auth.mfa.listFactors());
    return factores.totp.length ? pintarCodigo(factores.totp[0].id) : pintarActivar(factores.all.filter((f) => f.status !== 'verified'));
  }
  if (s.cambiarClave) return pintarClaveNueva();
  const [yo] = await pedir(nube.from('equipo').select('nombre, rol').eq('user_id', data.session.user.id));
  if (!yo) return cerrar('Esta cuenta no tiene acceso al panel.');
  s.yo = yo;
  await cargar();
  pintar();
}
async function salir() {
  if (await puedeDejarlo()) await cerrar();
}

// --- Lista --------------------------------------------------------------------------------------------
const FILTROS = {
  todos: ['Todos', () => true],
  sinvisar: ['Sin visar', (i) => !i.actual.visado_at && ['publicado', 'en_revision'].includes(i.actual.estado)],
  borrador: ['Borrador', (i) => i.actual.estado === 'borrador'],
  en_revision: ['En revisión', (i) => i.actual.estado === 'en_revision'],
  publicado: ['Publicado', (i) => !!i.publicada],
  rechazado: ['Rechazado', (i) => !!i.rechazada],
  retirado: ['Retirado', (i) => i.actual.estado === 'retirado'],
};
const chips = (i) => h('span', { className: 'fila' }, chip(ESTADOS[i.actual.estado], i.actual.estado),
  ['publicado', 'en_revision'].includes(i.actual.estado) && (i.actual.visado_at ? chip('Visado', 'visado') : chip('Sin visar', 'sinvisar')),
  i.abierta && i.publicada && chip('Hay una publicada', ''),
  i.rechazada && i.publicada && chip('Cambio rechazado', 'rechazado'));

function pintarLista(ul) {
  const texto = normalizar(s.busca);
  const lista = s.items.filter((i) => i.tipo === s.tipo && FILTROS[s.filtro][1](i) && normalizar(i.actual.datos.nombre).includes(texto));
  ul.replaceChildren(...(lista.length ? lista.map((i) => h('li', {}, h('button', {
    type: 'button', 'aria-current': String(i.id === s.elegido), onclick: () => abrir(s.tipo, i.id),
  }, h('strong', {}, i.actual.datos.nombre), chips(i)))) : [h('li', { className: 'nota' }, 'No hay nada con ese filtro.')]));
}
async function abrir(tipo, id) {
  if (!(await puedeDejarlo())) return;
  Object.assign(s, { tipo, elegido: id, edicion: null });
  pintar();
}
// Vuelve a leer lo que haya en Supabase, por si la otra persona ha cambiado algo.
async function actualizar() {
  await cargar();
  if (s.elegido && !elegido()) s.elegido = null;
  pintar();
}

function pintar() {
  const desplazado = document.querySelector('.lateral')?.scrollTop ?? 0;
  const ul = h('ul', { className: 'lista' });
  const pestana = (tipo, texto) => h('button', {
    type: 'button', className: 'pestana', 'aria-pressed': String(s.tipo === tipo),
    onclick: async () => {
      if (!(await puedeDejarlo())) return;
      Object.assign(s, { tipo, elegido: null, edicion: null, busca: '', filtro: 'todos' });
      pintar();
    },
  }, texto);
  const filtro = h('select', { 'aria-label': 'Estado', onchange: (ev) => { s.filtro = ev.target.value; pintarLista(ul); } },
    Object.entries(FILTROS).map(([k, [t, vale]]) => h('option', { value: k }, `${t} (${s.items.filter((i) => i.tipo === s.tipo && vale(i)).length})`)));
  filtro.value = s.filtro;
  const lateral = h('aside', { className: 'lateral pila' },
    h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar', value: s.busca, oninput: (ev) => { s.busca = ev.target.value; pintarLista(ul); } }),
    filtro, esAdmin() && boton(TIPOS[s.tipo].nueva, async () => {
      if (!(await puedeDejarlo())) return;
      s.elegido = null;
      editar({});
    }), ul);
  pintarLista(ul);
  app.replaceChildren(
    h('header', { className: 'cabecera' }, h('span', { className: 'marca' }, 'Petit Bocado'),
      h('nav', { className: 'fila' }, Object.entries(TIPOS).map(([k, t]) => pestana(k, t.pestana))),
      h('div', { className: 'fin' }, h('button', { type: 'button', className: 'enlace', onclick: async () => { if (await puedeDejarlo()) { s.edicion = null; hacer(actualizar, 'Actualizado'); } } }, 'Actualizar'),
        h('span', { className: 'nota' }, `${s.yo.nombre} · ${esAdmin() ? 'Administración' : 'Nutricionista'}`),
        h('button', { type: 'button', className: 'enlace', onclick: salir }, 'Salir'))),
    h('div', { className: 'cuerpo' }, lateral, s.edicion ? formulario() : elegido() ? ficha(elegido())
      : h('p', { className: 'centro' }, 'Elige una ficha de la lista.')));
  lateral.scrollTop = desplazado;
}

// --- Ficha --------------------------------------------------------------------------------------------
function ficha(i) {
  const v = i.actual;
  const datos = v.datos;
  const llamar = async (funcion, extra, hecho) => {
    const bien = await hacer(() => pedir(nube.rpc(funcion, { p_version: v.id, p_modificado: v.modificado_at, ...extra })), hecho);
    // Si ha fallado porque otra persona lo cambió, también conviene volver a leerlo.
    if (bien || funcion !== 'contenido_comentar') await hacer(actualizar);
  };
  const conMotivo = async (funcion, opciones, hecho) => {
    const motivo = await preguntar({ comentario: 'Motivo', obligatorio: true, clase: 'peligro', ...opciones });
    if (motivo) await llamar(funcion, { p_comentario: motivo }, hecho);
  };
  const acciones = [];
  if (esAdmin()) {
    acciones.push(boton(i.abierta ? 'Editar' : 'Corregir', () => editar((i.rechazada ?? v).datos), i.abierta ? '' : 'principal'));
    if (v.estado === 'borrador') acciones.push(boton('Enviar a revisión', () => llamar('contenido_enviar', {}, 'Enviado a revisión'), 'principal'));
    if (v.estado === 'en_revision') acciones.push(boton('Aprobar y publicar', () => publicar(i, llamar), 'principal'));
  }
  if (!esAdmin() && ['en_revision', 'publicado'].includes(v.estado) && !v.visado_at) {
    acciones.push(boton('Dar el visto bueno', async () => {
      const comentario = await preguntar({
        titulo: `Visar «${datos.nombre}»`, aceptar: 'Dar el visto bueno', comentario: 'Comentario (opcional)',
        cuerpo: h('p', {}, 'Quedará registrado, con tu nombre y la fecha, que has revisado este texto. Si alguien lo cambia, habrá que visarlo otra vez.'),
      });
      if (comentario !== null) await llamar('contenido_visar', { p_comentario: comentario }, 'Visado');
    }, 'principal'));
  }
  if (v.estado === 'en_revision') acciones.push(boton('Rechazar', () => conMotivo('contenido_rechazar', { titulo: `Rechazar «${datos.nombre}»`, aceptar: 'Rechazar' }, 'Rechazado'), 'peligro'));
  if (esAdmin() && i.tipo !== 'alimento' && i.publicada && !i.abierta) {
    acciones.push(boton('Retirar', () => conMotivo('contenido_retirar', {
      titulo: `Retirar «${datos.nombre}»`, aceptar: 'Retirar', cuerpo: h('p', {}, 'Deja de estar publicada. No se borra: se puede corregir y volver a publicar.'),
    }, 'Retirada'), 'peligro'));
  }
  acciones.push(boton('Comentar', async () => {
    const texto = await preguntar({ titulo: 'Comentario', comentario: 'Lo verá todo el equipo', obligatorio: true, aceptar: 'Guardar' });
    if (texto && (await hacer(() => pedir(nube.rpc('contenido_comentar', { p_version: v.id, p_comentario: texto })), 'Comentario guardado'))) pintar();
  }));

  const historial = h('ul', { className: 'historial' }, h('li', { className: 'nota' }, 'Cargando…'));
  pedir(nube.from('historial_contenido').select('*').eq('tipo', i.tipo).eq('contenido_id', i.id).order('id', { ascending: false }).limit(100))
    .then((filas) => historial.replaceChildren(...filas.map((f) => h('li', {}, h('strong', {}, `${f.accion[0].toUpperCase()}${f.accion.slice(1)}`), ` · ${f.quien_nombre} · ${fecha(f.momento)}`, f.detalle && h('div', {}, f.detalle)))))
    .catch((e) => historial.replaceChildren(h('li', { className: 'error' }, mensaje(e))));

  return h('main', { className: 'detalle' },
    h('div', { className: 'pila' },
      h('div', { className: 'pila' }, h('h1', {}, datos.nombre), chips(i),
        v.visado_at && h('p', { className: 'nota' }, `Visado por ${v.visado_nombre} el ${fecha(v.visado_at)}`)),
      i.rechazada && h('p', { className: 'aviso' }, 'El último cambio propuesto se rechazó; el motivo está en el historial. Al corregir partirás de ese texto.'),
      h('div', { className: 'fila' }, acciones),
      i.abierta && i.publicada && h('section', { className: 'tarjeta pila' }, h('h2', {}, 'Qué cambia respecto a lo publicado'), tablaCambios(i.tipo, i.publicada.datos, i.abierta.datos)),
      h('section', { className: 'tarjeta pila' }, h('h2', {}, 'Contenido'),
        h('table', { className: 'cambios' }, h('tbody', {}, CAMPOS[i.tipo].map((c) => h('tr', {}, h('th', {}, sinNota(c.texto)), celda(c, datos[c.id])))))),
      h('section', { className: 'tarjeta pila' }, h('h2', {}, 'Historial'), historial)),
    h('aside', { className: 'movil' }, h('p', { className: 'nota' }, 'Vista previa en el móvil'), vistaPrevia(i.tipo, i.id, datos)));
}

async function publicar(i, llamar) {
  const { datos, visado_at: visado } = i.abierta;
  const cambios = i.publicada ? cambiosEntre(i.tipo, i.publicada.datos, datos) : CAMPOS[i.tipo];
  const delicados = cambios.filter((c) => c.seguridad);
  const respuesta = await preguntar({
    titulo: `Publicar «${datos.nombre}»`, aceptar: 'Aprobar y publicar',
    cuerpo: [
      !visado && h('p', { className: 'aviso' }, 'Todavía no lo ha visado la nutricionista. En el historial quedará como «publicar sin visar».'),
      i.publicada ? tablaCambios(i.tipo, i.publicada.datos, datos, cambios) : h('p', {}, 'Es una ficha nueva.'),
    ],
    casilla: delicados.length ? 'He comprobado los datos de seguridad (en rojo, o todos si la ficha es nueva)' : !visado && 'Entiendo que se publica sin visar',
  });
  if (respuesta !== null) await llamar('contenido_publicar', {}, 'Publicado');
}

// La misma versión sencilla que entiende la app (src/markdown.tsx).
function markdown(texto) {
  const enLinea = (t) => t.split(/(\*\*[^*]+\*\*)/).map((x) => (/^\*\*.+\*\*$/.test(x) ? h('strong', {}, x.slice(2, -2)) : x));
  return texto.split('\n').map((x) => x.trim()).filter(Boolean).map((t) => {
    if (t.startsWith('> ')) return h('p', { className: 'aviso' }, enLinea(t.slice(2)));
    if (t.startsWith('### ')) return h('h3', {}, t.slice(4));
    if (t.startsWith('## ')) return h('h2', {}, t.slice(3));
    const paso = t.match(/^(\d+)\. (.+)/);
    if (paso) return h('div', { className: 'paso' }, h('span', { className: 'num' }, paso[1]), h('p', {}, enLinea(paso[2])));
    if (t.startsWith('- ')) return h('div', { className: 'paso' }, '•', h('p', {}, enLinea(t.slice(2))));
    return h('p', {}, enLinea(t));
  });
}

function vistaPrevia(tipo, id, d) {
  const sinFoto = () => h('div', { className: 'foto' }, 'Sin foto');
  // La subida desde el panel o, si no hay, la que lleva la app. Las guías no llevan ninguna.
  const ruta = d.foto ? urlFoto(d.foto) : id && tipo !== 'guia' ? `fotos/${tipo}/${id}.jpg` : null;
  const imagen = ruta ? h('img', { className: 'foto', src: ruta, alt: '', onerror: (ev) => ev.target.replaceWith(sinFoto()) }) : tipo === 'guia' ? null : sinFoto();
  if (tipo === 'guia') {
    return h('div', { className: 'pantalla', tabIndex: 0 }, h('div', { className: 'hoja alta' }, h('h1', {}, d.nombre || 'Título'),
      d.urgente ? h('p', { className: 'llamar' }, 'Llamar al 112') : h('p', {}, d.resumen || '…'), imagen,
      h('div', { className: 'forma pila' }, markdown(d.texto ?? '')),
      h('p', { className: 'nota' }, 'Información orientativa: no sustituye el consejo de tu pediatra.'),
      h('p', { className: 'nota' }, 'Fuentes'), (d.fuentes ?? []).map((f) => {
        const [nombre, url] = f.split(' | ');
        return h('p', {}, /^https:\/\//.test(url ?? '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, nombre) : `${f} (falta la dirección)`);
      })));
  }
  const lista = (x) => x ?? [];
  if (tipo === 'alimento') {
    return h('div', { className: 'pantalla', tabIndex: 0 }, imagen, h('div', { className: 'hoja alta' },
      h('p', { className: 'etiqueta' }, `${GRUPOS[d.grupo] ?? ''} · desde ${d.edadMin ?? '…'} meses`), h('h1', {}, d.nombre || 'Nombre'),
      h('div', { className: 'fila' }, d.hierro && chip('Rico en hierro', 'publicado'), d.alergeno && chip(`Alérgeno: ${d.alergeno}`, 'borrador')),
      d.aviso && h('p', { className: 'aviso' }, d.aviso), h('h2', {}, 'Cómo ofrecérselo'),
      [['En trozos (BLW)', d.blw], ['Triturado', d.triturado]].map(([t, x]) => h('div', { className: 'forma' }, h('strong', {}, t), h('p', {}, x || '…'))),
      h('p', { className: 'nota' }, 'Sin sal ni azúcar añadidos. Nunca le dejes comer solo ni tumbado.')));
  }
  const formas = lista(d.formas).length === 2 ? 'BLW y triturado' : { blw: 'BLW', triturado: 'Triturado' }[lista(d.formas)[0]] ?? '…';
  const n = lista(d.ingredientes).length;
  return h('div', { className: 'pantalla', tabIndex: 0 }, imagen, h('div', { className: 'hoja' },
    h('p', { className: 'etiqueta' }, `Desde ${d.edadMin ?? '…'} meses · ${formas}`), h('h1', {}, d.nombre || 'Nombre'),
    h('div', { className: 'datos' }, [[`${d.minutos ?? '…'} min`, 'Tiempo'], [n, n === 1 ? 'Ingrediente' : 'Ingredientes'], [d.conservacion || '…', 'Conservación']]
      .map(([a, b]) => h('div', {}, h('b', {}, String(a)), b))),
    lista(d.alergenos).length > 0 && h('p', { className: 'aviso' }, h('strong', {}, `Alérgenos: ${d.alergenos.join(', ')}. `), d.aviso || AVISO_ALERGENOS),
    h('h2', {}, 'Ingredientes'), lista(d.ingredientes).map((x) => h('p', {}, `•  ${x}`)),
    d.aviso && !lista(d.alergenos).length && h('p', {}, d.aviso),
    h('h2', {}, 'Paso a paso'), lista(d.pasos).map((x, k) => h('div', { className: 'paso' }, h('span', { className: 'num' }, String(k + 1)), h('p', {}, x)))));
}

// --- Edición ------------------------------------------------------------------------------------------
function editar(datos) {
  const i = elegido();
  s.edicion = { original: datos, datos: structuredClone(datos), id: i?.id ?? null, modificado: i?.abierta?.modificado_at ?? null };
  pintar();
}
const hayCambios = () => !!s.edicion && cambiosEntre(s.tipo, s.edicion.original, s.edicion.datos).length > 0;
async function puedeDejarlo() {
  if (!hayCambios()) return true;
  return (await preguntar({ titulo: 'Hay cambios sin guardar', cuerpo: h('p', {}, 'Si sigues, se pierden.'), aceptar: 'Descartarlos', clase: 'peligro' })) !== null;
}
window.addEventListener('beforeunload', (ev) => { if (hayCambios()) ev.preventDefault(); });

// Reduce la foto en el propio navegador. Al volver a dibujarla se pierden los datos ocultos (lugar, móvil…).
async function prepararFoto(archivo) {
  let imagen;
  try {
    imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se puede abrir esa foto. Prueba con un JPG o PNG.');
  }
  const escala = Math.min(1, 1200 / Math.max(imagen.width, imagen.height));
  const lienzo = h('canvas', { width: Math.round(imagen.width * escala), height: Math.round(imagen.height * escala) });
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.82));
  if (!blob || blob.size > 1048576) throw new Error('La foto pesa demasiado. Prueba con otra.');
  return blob;
}
function controlFoto(d, cambia) {
  const quitar = boton('Quitar la foto subida', () => { delete d.foto; delete d.fotoOrigen; document.getElementById('campo-fotoOrigen').value = ''; poner(); });
  const poner = () => { quitar.hidden = !d.foto; cambia(); };
  quitar.hidden = !d.foto;
  const archivo = h('input', {
    type: 'file', accept: 'image/jpeg,image/png,image/webp',
    onchange: async () => {
      const [f] = archivo.files;
      if (!f) return;
      await hacer(async () => {
        const blob = await prepararFoto(f);
        const ruta = `pendiente/${crypto.randomUUID()}`;
        fotosNuevas.set(ruta, { blob, url: URL.createObjectURL(blob) });
        d.foto = ruta;
        // Es otra foto: hay que volver a decir de quién es.
        delete d.fotoOrigen;
        document.getElementById('campo-fotoOrigen').value = '';
        poner();
      });
      archivo.value = '';
    },
  });
  return h('div', { className: 'campo' }, h('label', { className: 'campo' }, h('span', {}, 'Cambiar la foto'), archivo), h('div', {}, quitar));
}
// Sube la foto pendiente. Cada foto es un archivo nuevo: la publicada no cambia hasta que se apruebe.
async function subirFoto(datos, id) {
  const pendiente = fotosNuevas.get(datos.foto);
  if (!pendiente?.blob) return;
  const ruta = `${s.tipo}/${id}/${crypto.randomUUID()}.jpg`;
  const { error } = await nube.storage.from('fotos').upload(ruta, pendiente.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  fotosNuevas.set(ruta, { url: pendiente.url });
  datos.foto = ruta;
}

function control(c, d, cambia) {
  if (c.tipo === 'foto') return controlFoto(d, cambia);
  const poner = (valor) => {
    if (valor === undefined) delete d[c.id];
    else d[c.id] = valor;
    cambia();
  };
  const valor = d[c.id];
  const lineas = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
  if (c.tipo === 'casillas') {
    // Se conservan los valores que ya tuviera aunque no estén en la lista, y el orden en que estaban.
    const opciones = { ...Object.fromEntries((valor ?? []).map((v) => [v, v])), ...c.opciones };
    return h('fieldset', {}, h('legend', {}, c.texto), h('div', { className: 'fila' }, Object.entries(opciones).map(([k, t]) => h('label', { className: 'opcion' },
      h('input', { type: 'checkbox', checked: (valor ?? []).includes(k), onchange: (ev) => { const resto = (d[c.id] ?? []).filter((x) => x !== k); poner(ev.target.checked ? [...resto, k] : resto); } }), t))));
  }
  if (c.tipo === 'si') {
    return h('label', { className: 'opcion' }, h('input', { type: 'checkbox', checked: !!valor, onchange: (ev) => poner(ev.target.checked) }), h('span', {}, c.texto, c.nota && h('small', { className: 'nota bloque' }, c.nota)));
  }
  let campo;
  if (c.tipo === 'lista' || c.tipo === 'alimento') {
    const nombres = s.items.filter((i) => i.tipo === 'alimento' && i.publicada).map((i) => i.publicada.datos.nombre).sort((a, b) => a.localeCompare(b, 'es'));
    const opciones = c.tipo === 'alimento' ? Object.fromEntries(nombres.map((n) => [n, n])) : { ...c.opciones };
    if (valor && !(valor in opciones)) opciones[valor] = valor;
    campo = h('select', { required: !c.opcional, onchange: (ev) => poner(ev.target.value || undefined) },
      !c.opcional && h('option', { value: '' }, 'Elige…'), Object.entries(opciones).map(([k, t]) => h('option', { value: k }, t)));
    campo.value = valor ?? '';
  } else if (['largo', 'lineas', 'texto'].includes(c.tipo)) {
    campo = h('textarea', { required: !c.opcional, rows: { largo: 3, lineas: 7, texto: 24 }[c.tipo], value: c.tipo === 'lineas' ? (valor ?? []).join('\n') : valor ?? '',
      oninput: (ev) => poner(c.tipo === 'lineas' ? lineas(ev.target.value) : ev.target.value.trim() || undefined) });
  } else {
    campo = h('input', { id: `campo-${c.id}`, type: c.tipo === 'numero' ? 'number' : 'text', required: !c.opcional, maxLength: c.opcional ? 300 : 120, value: valor ?? '',
      oninput: (ev) => poner(ev.target.value.trim() === '' ? undefined : c.tipo === 'numero' ? Number(ev.target.value) : ev.target.value.trim()) });
    if (c.tipo === 'numero') Object.assign(campo, { min: c.min, max: c.max, step: 1 });
  }
  return h('label', { className: 'campo' }, h('span', {}, c.texto), campo, c.nota && h('small', { className: 'nota' }, c.nota));
}

function formulario() {
  const e = s.edicion;
  const movil = h('div');
  const refrescar = () => {
    const arriba = movil.firstChild?.scrollTop ?? 0;
    movil.replaceChildren(vistaPrevia(s.tipo, e.id, e.datos));
    movil.firstChild.scrollTop = arriba;
  };
  refrescar();
  const guardar = async (ev) => {
    ev.preventDefault();
    if (s.ocupado) return;
    if (s.tipo === 'receta' && !e.datos.formas?.length) return avisar('Elige al menos una forma: BLW o triturado.');
    const datos = { ...e.datos };
    if (s.tipo === 'receta') datos.alergenos ??= [];
    if (datos.foto && !datos.fotoOrigen) return avisar('Indica de quién es la foto.');
    if (!datos.foto) delete datos.fotoOrigen;
    const id = e.id ?? aId(datos.nombre);
    if (!id) return avisar('El nombre necesita alguna letra.');
    if (!e.id && buscar(s.tipo, id)) return avisar('Ya hay una ficha con ese nombre. Búscala en la lista y corrígela.');
    const delicados = cambiosEntre(s.tipo, e.original, datos).filter((c) => c.seguridad);
    if (e.id && delicados.length) {
      const sigue = await preguntar({
        titulo: 'Cambias datos de seguridad', cuerpo: tablaCambiosGuardado(delicados, e.original, datos),
        casilla: 'Lo he comprobado', aceptar: 'Guardar',
      });
      if (sigue === null) return;
    }
    const bien = await hacer(async () => {
      await subirFoto(datos, id);
      e.datos.foto = datos.foto; // si falla el guardado, al repetir no se sube otra vez
      if (!datos.foto) delete e.datos.foto;
      await pedir(nube.rpc('contenido_guardar', { p_tipo: s.tipo, p_id: id, p_datos: datos, p_modificado: e.modificado }));
    }, 'Guardado como borrador');
    // Si falla, se queda el formulario con lo escrito.
    if (!bien) return;
    Object.assign(s, { elegido: id, edicion: null });
    await hacer(actualizar);
  };
  return h('main', { className: 'detalle' },
    h('form', { className: 'pila', onsubmit: guardar },
      h('h1', {}, e.id ? `Corregir «${e.original.nombre}»` : TIPOS[s.tipo].nueva),
      h('p', { className: 'nota' }, 'Se guarda como borrador: lo publicado no cambia hasta que se apruebe.'),
      CAMPOS[s.tipo].map((c) => control(c, e.datos, refrescar)),
      h('div', { className: 'fila' }, h('button', { className: 'boton principal' }, 'Guardar borrador'),
        boton('Cancelar', async () => { if (await puedeDejarlo()) { s.edicion = null; pintar(); } }))),
    h('aside', { className: 'movil' }, h('p', { className: 'nota' }, 'Vista previa en el móvil'), movil));
}
function tablaCambiosGuardado(campos, antes, ahora) {
  return h('table', { className: 'cambios' }, h('thead', {}, h('tr', {}, ['Campo', 'Antes', 'Ahora'].map((t) => h('th', {}, t)))),
    h('tbody', {}, campos.map((c) => h('tr', { className: 'seguridad' }, h('th', {}, c.texto), h('td', {}, mostrar(c, antes[c.id])), h('td', {}, mostrar(c, ahora[c.id]))))));
}

entrar().catch((e) => pintarEntrar(mensaje(e)));
