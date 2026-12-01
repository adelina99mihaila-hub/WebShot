//AJUSTES DEL FORMULARIO

// Mostrar el valor del rango de profundidad de rastreo
const crawlDepth = document.getElementById("crawl-depth");
// Valor actual de la profundidad de rastreo
const depthValue = document.getElementById("depth-value");
//Variable para el id
let crawlIdActual = sessionStorage.getItem("crawlIdActual");

// Actualizar el valor mostrado cuando se cambie el rango
crawlDepth.addEventListener("input", function () {
    depthValue.textContent = this.value;
});

//Limite de URLs a procesar
const urlLimit = document.getElementById("url-limit");

urlLimit.addEventListener("input", function () {
    if (this.value < 1) {
        this.value = 1;
    }

    if (this.value > 100) {
        this.value = 100;
    }
});

// Dominios permitidos (elimina espacios en blanco al escribir)

const allowedDomains = document.getElementById("allowed-domains");
allowedDomains.addEventListener("input", function () {
    allowedDomains.value = allowedDomains.value.replace(/\s+/g, '');
});

// Checkbox para respetar robots.txt
const respetarRobots = document.getElementById("respect-robots");

//Activación del loader al analizar la página
const estadoBusqueda = document.getElementById("estadoCarga");

//Mensajes de error
const mensajeBusqueda = document.getElementById("mensaje-busqueda");

//NAVEGACIÓN ENTRE PÁGINAS

function reiniciarFlujo() {
    const clavesSesion = ["crawlIdActual", "paginaActual", "historialActivoKey", "filasTabla", "webshot-configuracion-pag3", "webshot-resultado",
        "webshot-config-generada"];

    clavesSesion.forEach(function (clave) {
        sessionStorage.removeItem(clave);
    });
    window.location.reload();

}

const paginasFlujo = ["pagina-1", "pag2", "pag3", "pag4"];
const mensajeFlujo = document.getElementById("mensaje-flujo");


//Función encargada de actualizar el indicador de pasos (navbar)
function actualizarIndicador(pagina) {

    //Busca la posición de la página en el array
    const pasoActual = paginasFlujo.indexOf(pagina);

    //Constante para el Navbar
    const indicador = document.querySelector(".indicador-pasos");

    //Oculto en la página de inicio
    indicador.hidden = pagina === "inicio";

    //Recorre los botones y obtiene el paso actual para modificar los estilos
    indicador.querySelectorAll("[data-pagina]").forEach(function (boton) {

        const paso = paginasFlujo.indexOf(boton.dataset.pagina);

        boton.classList.toggle("activo", paso === pasoActual);
        boton.classList.toggle("completado", paso < pasoActual);

        if (paso === pasoActual) {
            boton.setAttribute("aria-current", "step");
        } else {
            boton.removeAttribute("aria-current");
        }
    });
}

//Recorre los botones y añade el evento de click
document.querySelectorAll(".indicador-pasos [data-pagina]").forEach(function (boton) {
    boton.addEventListener("click", async function () {

        const paginaVisible = document.querySelector(".pagina:not([hidden])");
        const destino = boton.dataset.pagina;

        if (!paginaVisible || paginaVisible.id === destino) return;

        const pasoActual = paginasFlujo.indexOf(paginaVisible.id);
        const pasoDestino = paginasFlujo.indexOf(destino);

        // Al retroceder, navega sin volver a preparar la configuración.
        if (pasoDestino < pasoActual) {
            mostrarPagina(destino);
            return;
        }

        if (destino === "pag2") {
            const filas = Array.from(tabla.querySelectorAll("tr"))
                .filter(fila => fila.querySelector('input[type="checkbox"]').checked);

            if (!validarSeleccionUrls(filas)) return;
        }

        if (destino === "pag3" && !await window.prepararConfiguracionPorPagina()) {
            return;
        }

        if (destino === "pag4") {

            if (paginaVisible.id !== "pag3" || !leerConfigPag3()) {
                if (!await window.prepararConfiguracionPorPagina()) return;
            }
            if (!await generarCapturas({ reutilizar: true })) {
                return;
            }

            mostrarResultados();
        }

        mostrarPagina(destino);
    });
});

//Función para mostrar la página correspondiente y ocultar las demás
function mostrarPagina(idPagina, guardarHistorial = true) {

    //Recorre todas las secciones y muestra solo la del id seleccionado
    document.querySelectorAll(".pagina").forEach(function (pagina) {
        pagina.hidden = pagina.id !== idPagina;
    });

    //Si estamos en inicio ocultamos el navbar
    const navbar = document.getElementById("navbar-menu");

    if (navbar) {
        navbar.hidden = idPagina === "inicio";
    }
    //Scroll al principio de la página
    window.scrollTo(0, 0);

    sessionStorage.setItem("paginaActual", idPagina);

    actualizarIndicador(idPagina);

    if (guardarHistorial) {
        history.pushState({ pagina: idPagina }, "", "#" + idPagina);
    }
}
document.getElementById("nav-inicio").addEventListener("click", reiniciarFlujo);

// Escuchar el evento popstate para manejar la navegación hacia atrás y hacia adelante
window.addEventListener("popstate", function (e) {
    const destino = (e.state && e.state.pagina) || "inicio";
    if (destino === "inicio") {
        reiniciarFlujo();
        return;
    }
    mostrarPagina(destino, false);
});

//======  PÁGINA 1  ========
//Gestion de URLs y filtros

let activeFilter = "all";

//Elementos de la página de inicio
const formulario = document.getElementById("search-box");
const inputUrl = document.getElementById("url-input");
const paginaInicio = document.getElementById("inicio");

//Elementos para el historico
const listaHistorico = document.getElementById("lista-historico");
const CLAVE_HISTORIAL = "webshot-historial"; //Clave para el historial
const MAX_HISTORIAL = 10; //Maximo de busquedas para el historial
let historialActivoKey = sessionStorage.getItem("historialActivoKey"); //Clave en la sesion
let seleccionHistoriaPendiente = null;

//Función para normalizar una url como clave de búsqueda
function claveBusqueda(urlTexto) {

    const textoConProtocolo = /^https?:\/\//i.test(urlTexto)
        ? urlTexto
        : "https://" + urlTexto;

    //Covertimos el texto a objeto
    const url = new URL(textoConProtocolo);

    //Eliminamos el fragmento que aparece después de #.
    //Por ejemplo, https://ejemplo.com/pagina#contacto
    //se convierte en https://ejemplo.com/pagina.
    url.hash = "";

    //Devolvemos la url normalizada
    return url.href;
}

//Función para leer el historial guardado
function leerHistorial() {

    try {

        //Recuperamos el historial
        const historial = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL) || "[]");

        //Comprobamos que sea un array
        if (!Array.isArray(historial)) {

            return [];
        }

        //Filtramos y conservamos las entradas con la estructura esperada
        return historial.filter(function (entrada) {

            // Comprobamos que:
            // 1. La entrada exista.
            // 2. Su propiedad clave sea un texto.
            // 3. Su propiedad url sea un texto.
            // 4. Exista la propiedad opciones.
            // 5. La propiedad seleccionadas sea un array.
            return entrada &&
                typeof entrada.clave === "string" &&
                typeof entrada.url === "string" &&
                entrada.opciones &&
                Array.isArray(entrada.seleccionadas);
        });
    } catch (error) {
        console.error("No se pudo leer el historial:", error);
        return [];
    }
}

//Función para guardar el hstorial
function guardarHistorial(historial) {

    try {
        //Convertimos el array en Json y lo gradamos con la clave
        localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
        return true;

    } catch (error) {
        console.error("No se pudo guardar el historial:", error);
        return false;
    }
}

//Función para el tiempodel historial
function tiempoRelativo(fecha) {

    //Se calcula los minutos desde la fecha de la búsqueda
    const minutos = Math.max(0, Math.floor((Date.now() - fecha) / 60000));

    if (minutos < 1) return "ahora"; //Si ha pasado menos de un minuto aparece "ahora"
    if (minutos < 60) return `hace ${minutos} min`; //Menos de una hora salen los minutos

    //Si ha pasado mas de una hora se muestran las horas sin minutos (se redondea hacia abajo)
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;

    //Lo mismo para los días, redondeamos hacia abajo
    const dias = Math.floor(horas / 24);


    if (dias < 30) return `hace ${dias} días`;

    //Para mas de 30 dias se muestra la fecha
    return new Date(fecha).toLocaleDateString("es");
}

//Función para mostrar el historial
function mostrarHistorial() {

    //Primero borramos los elementos anteriores para actualizar
    listaHistorico.replaceChildren();

    //leemos el historial guardado
    const historial = leerHistorial();

    //Comprobamos si hay alguna búsqueda guuardada
    if (historial.length === 0) {

        const vacio = document.createElement("p");
        vacio.textContent = "Tus búsquedas anteriores aparecerán aquí.";
        listaHistorico.appendChild(vacio);
        return;

    }

    //Para cada entrada creamos un botón con los datos
    historial.forEach(function (entrada) {

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "historico__elemento";

        const datos = document.createElement("span");
        datos.className = "historico__datos";

        //dominio de la url 
        const dominio = new URL(entrada.url).hostname.replace(/^www\./i, "");

        const nombre = document.createElement("strong");
        nombre.textContent = dominio;

        //mostramos tambien la url completa
        const url = document.createElement("span");
        url.className = "historico__url";
        url.textContent = entrada.url;

        //mostramos la fecha
        const fecha = document.createElement("span");
        fecha.className = "historico__fecha";
        fecha.textContent = tiempoRelativo(entrada.fecha);

        //Añadimos los datos al contenedor
        datos.append(nombre, url);
        //Se puede recuperar la búsqueda al pulsar el botón
        boton.append(datos, fecha);

        //Al pulsar el boton se ejecuta la función que ejecuta una nueva búsqueda
        boton.addEventListener("click", function () {
            inputUrl.value = entrada.url;
            crawlDepth.value = entrada.opciones.maxDepth;
            depthValue.textContent = entrada.opciones.maxDepth;
            urlLimit.value = entrada.opciones.maxUrls;
            allowedDomains.value = entrada.opciones.allowedDomains;
            respetarRobots.checked = entrada.opciones.respectRobots;
            seleccionHistoriaPendiente = entrada.seleccionadas;
            formulario.requestSubmit();
        });

        //Añadimos el botón al contenedor
        listaHistorico.appendChild(boton);
    });


}
mostrarHistorial();


//Elementos de la tabla de resultados
const paginaResultados = document.getElementById("pagina-1");
const tabla = document.getElementById("results-body");
const mensajeVacio = document.getElementById("empty-message");

//Elementos de total de urls
const total = document.getElementById("total-count");
const totalAbajo = document.getElementById("bottom-total-count");

//Elementos de búsqueda y filtrado
const searchInput = document.getElementById("search-input");
const filterButtons = document.querySelectorAll(".filter-button");
const selectAll = document.getElementById("select-all");
const bottomSelectedCount = document.getElementById("bottom-selected-count");
const processButton = document.getElementById("process-button");

function validarSeleccionUrls(filas) {
    mensajeFlujo.textContent = "";
    mensajeFlujo.hidden = true;

    if (filas.length === 0) {
        mensajeFlujo.textContent = "Selecciona al menos una URL para continuar.";
        mensajeFlujo.hidden = false;
        mensajeFlujo.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
    }

    if (filas.some(fila => fila.dataset.estado !== "ok")) {
        mensajeFlujo.textContent = "Selecciona únicamente URLs con estado OK para continuar.";
        mensajeFlujo.hidden = false;
        mensajeFlujo.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
    }

    return true;
}

//Analiza la URL enviada por el usuario y la añade a la tabla de resultados
//La función async nos permite esperarla respuesta del servidor
formulario.addEventListener("submit", async function (evento) {

    evento.preventDefault();

    //Leemos la url y le quitamos los espacios
    const texto = inputUrl.value.trim();

    //Si el texto está vacío, no hacemos nada
    if (texto === "") return;
    mensajeBusqueda.textContent = "";
    mensajeBusqueda.hidden = true;

    const seleccionSolicitada = seleccionHistoriaPendiente;
    seleccionHistoriaPendiente = null;
    //Visibiliza el loader
    estadoBusqueda.hidden = false;

    try {
        //Enviamos la URL al servidor con una petición POST a la ruta /api/crawl
        const response = await fetch("/api/crawl", {
            method: "POST",
            headers: {
                //Indicamos que el contenido que enviamos es JSON
                "Content-Type": "application/json"
            },

            //Convertimos el objeto con la URL en un string JSON para enviarlo al servidor
            //enviamos url, profundidad máxima, límite de urls, dominios permitidos y si se respeta robots.txt
            body: JSON.stringify({
                url: texto,
                maxDepth: Number(crawlDepth.value),
                maxUrls: Number(urlLimit.value),
                allowedDomains: allowedDomains.value.trim(),
                respectRobots: respetarRobots.checked
            })
        });


        //Convertimos la respuesta del servidor en un objeto JSON   
        const resultado = await response.json();

        //Si el servidor devuelve un error, mostramos un mensaje de alerta y salimos de la función
        if (!response.ok) {

            mensajeBusqueda.textContent = resultado.error || "Error al analizar la URL";
            mensajeBusqueda.hidden = false;
            return;
        }

        //Comprueba que la respuesta incluya una lista de páginas
        if (!Array.isArray(resultado.pages)) {
            throw new Error("Respuesta inesperada del servidor");
        }
        //Comprobación del id del rastreo
        if (typeof resultado.crawlId !== "string" || resultado.crawlId === "") {
            throw new Error("La respuesta no incluye un identificador de rastreo válido");
        }
        //Guardamos el identificador en una variable
        crawlIdActual = resultado.crawlId;
        //Guardamos el identificador 
        sessionStorage.setItem("crawlIdActual", crawlIdActual);

        //normalizamos la url
        const urlGuardada = claveBusqueda(texto);
        //recuperamos el historial
        const historial = leerHistorial();

        //Objeto con la información de la búsqueda actual
        const entradaActual = {
            clave: urlGuardada,
            url: urlGuardada,
            nombre: new URL(urlGuardada).hostname,
            fecha: Date.now(),
            opciones: {
                maxDepth: Number(crawlDepth.value),
                maxUrls: Number(urlLimit.value),
                allowedDomains: allowedDomains.value.trim(),
                respectRobots: respetarRobots.checked
            },
            //guardamos las paginas seleccionadas, usamos un array vacio por defecto
            seleccionadas: seleccionSolicitada || []
        };
        //Array con el historial actualizado
        const historialActualizado = [
            //La búsqueda actual va en primera posición
            entradaActual,
            //filtramos que no tengan la misma clave que la actual
            ...historial.filter(function (entrada) {
                return entrada.clave !== urlGuardada;
            })
        ].slice(0, MAX_HISTORIAL); //respetamos el limite de 10 búsquedas

        //guardamos la clave de la búsqueda actual
        historialActivoKey = urlGuardada;
        //la guardamos en sessionstorage
        sessionStorage.setItem("historialActivoKey", historialActivoKey);

        //Comprobamos que se guarde correctamente o lanzamos error
        if (!guardarHistorial(historialActualizado)) {
            alert("El rastreo terminó, pero no se pudo guardar en el historial.");
        }

        //mostramos el historial
        mostrarHistorial();
        //Elimina las filas de resultados anteriores y desmarcamos el checkbox de "Seleccionar todo"
        tabla.replaceChildren();
        selectAll.checked = false;

        //Recorre cada página devuelta por el servidor y crea una fila en la tabla de resultados
        resultado.pages.forEach(function (pagina) {

            const fila = document.createElement("tr");

            //Si la página no tiene un estado, se le asigna "error" por defecto
            const estado = String(pagina.status || "error");

            //Nombre para la Ruta   /NUEVO
            const ruta = new URL(pagina.url).pathname;

            fila.dataset.estado = estado.toLowerCase();
            fila.dataset.url = pagina.url;

            const celdaSeleccion = document.createElement("td");
            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";
            checkbox.setAttribute("aria-label", `Seleccionar ${pagina.url}`);
            //Si la búsqueda es del historial se marcan las paginas que estuvieran seleccionadas
            checkbox.checked = entradaActual.seleccionadas.includes(pagina.url);
            celdaSeleccion.appendChild(checkbox);
            fila.appendChild(celdaSeleccion);

            //Añade las celdas con los datos de la página a la fila
            [pagina.title, ruta, pagina.depth, estado].forEach(function (valor) {
                const celda = document.createElement("td");
                celda.textContent = valor ?? " ";
                fila.appendChild(celda);
            });

            //Actualiza los contadores al cambiar la selección
            checkbox.addEventListener("change", actualizarContadores);

            tabla.appendChild(fila);
        });

        inputUrl.value = "";

        actualizarContadores();
        aplicarFiltros();
        mostrarPagina("pagina-1");

    } catch (e) {

        mensajeBusqueda.textContent = "Error al analizar la URL: " + e.message;
        mensajeBusqueda.hidden = false;

    } finally { //Vuelve a ocultar el loader
        estadoBusqueda.hidden = true;
    }

});

// Función para aplicar filtros de búsqueda y estado a las filas de la tabla
function aplicarFiltros() {
    const textoBuscado = searchInput.value.trim().toLowerCase();
    const filas = tabla.querySelectorAll("tr");

    filas.forEach(function (fila) {
        const textoFila = fila.textContent.trim().toLowerCase();
        const coincideBusqueda = textoFila.includes(textoBuscado);
        const coincideFiltro = activeFilter === "all" || fila.dataset.estado === activeFilter;

        fila.hidden = !(coincideBusqueda && coincideFiltro);
    });
    actualizarEstadoSeleccionTodo();
}
function obtenerCheckboxesSeleccionables() {
    return Array.from(tabla.querySelectorAll("tr"))
        .filter(fila => !fila.hidden && fila.dataset.estado === "ok")
        .map(fila => fila.querySelector("input[type='checkbox']"))
        .filter(Boolean);
}

function actualizarEstadoSeleccionTodo() {
    const checkboxes = obtenerCheckboxesSeleccionables();
    const seleccionados = checkboxes.filter(checkbox => checkbox.checked).length;

    selectAll.disabled = checkboxes.length === 0;
    selectAll.checked =
        checkboxes.length > 0 && seleccionados === checkboxes.length;
    selectAll.indeterminate =
        seleccionados > 0 && seleccionados < checkboxes.length;
}

searchInput.addEventListener("input", aplicarFiltros);

//Botones de filtro: "Todos", "OK" y "Error"
filterButtons.forEach(function (boton) {
    boton.addEventListener("click", function () {
        filterButtons.forEach(function (b) {
            b.classList.remove("active", "boton-principal");
            b.classList.add("boton-claro");
        });
        boton.classList.add("active", "boton-principal");
        boton.classList.remove("boton-claro");

        activeFilter = boton.dataset.filter;
        aplicarFiltros();
    });
});

//Actualiza los contadores de filas totales
function actualizarContadores() {
    const checkboxesFilas = tabla.querySelectorAll("input[type='checkbox']");
    const totalFilas = checkboxesFilas.length;

    //Array para las filas marcadas
    const marcados = Array.from(checkboxesFilas).filter(function (c) {
        return c.checked;
    });
    const totalMarcados = marcados.length;

    //Actualiza los contadores en la interfaz
    total.textContent = totalFilas;
    totalAbajo.textContent = totalFilas;
    bottomSelectedCount.textContent = totalMarcados;

    //Deshabilita el botón de procesar según si hay filas marcadas
    processButton.disabled = totalMarcados === 0;

    mensajeVacio.hidden = totalFilas > 0;

    // Guarda el estado de los checkboxes en sessionStorage para restaurarlo después de recargar la página
    checkboxesFilas.forEach(c => c.toggleAttribute('checked', c.checked));
    sessionStorage.setItem("filasTabla", tabla.innerHTML);

    //En caso de que haya una clave de historial
    if (historialActivoKey) {
        //leemos el historial
        const historial = leerHistorial();
        //buscamos la entrada que corresponda
        const entrada = historial.find(function (item) {
            return item.clave === historialActivoKey;
        });
        //Si encontramos la entrada actualizamos las páginas deleccionadas
        if (entrada) {

            entrada.seleccionadas = Array.from(
                tabla.querySelectorAll("tr")
            )
                //Filtramos las casillas que estan marcadas
                .filter(function (fila) {
                    const checkbox = fila.querySelector("input[type='checkbox']");
                    return checkbox && checkbox.checked;
                })
                .map(function (fila) {
                    return fila.dataset.url;
                });

            guardarHistorial(historial);
        }
    }
}

//Listener para el checkbox "Seleccionar todo"
selectAll.addEventListener("change", function () {
    obtenerCheckboxesSeleccionables().forEach(function (checkbox) {
        checkbox.checked = selectAll.checked;
    });

    actualizarContadores();
});

//Boton para procesar las URLs seleccionadas y pasar a la siguiente página
processButton.addEventListener("click", function () {
    const filas = Array.from(tabla.querySelectorAll("tr"))
        .filter(fila => fila.querySelector('input[type="checkbox"]').checked);

    if (!validarSeleccionUrls(filas)) return;
    mostrarPagina("pag2");
});


//======  PÁGINA 2  ========
//Gestión de puntos de scroll y tamaños de viewport

//Función para repartir los puntos de scroll
function repartirPuntosScroll() {

    //Convertimos todos los puntos(pastillas) en un array
    const puntos = Array.from(
        contenedorPuntosScroll.querySelectorAll(".puntos__item")
    );

    //Repartimos proporcionalmente los puntos entre 0% y 100%
    puntos.forEach(function (punto, indice) {
        const porcentaje = puntos.length === 1
            ? 0
            : Math.round(indice * 100 / (puntos.length - 1));

        //Añadimos el porcentaje a cada punto
        const valor = punto.querySelector(".puntos__valor");
        valor.textContent = String(porcentaje);
        valor.setAttribute("aria-label", `${porcentaje} por ciento`);

        punto.querySelector(".puntos__quitar").setAttribute(
            "aria-label",
            `Eliminar punto de scroll del ${porcentaje} %`
        );
    });
}
// Función para crear un nuevo punto de scroll
function crearPunto(valor) {

    const punto = document.createElement("span");
    punto.className = "puntos__item";

    const porcentaje = document.createElement("span");
    porcentaje.className = "puntos__valor";
    porcentaje.textContent = valor;
    porcentaje.setAttribute("aria-label", `${valor} por ciento`);

    //Botón y evento para quitar el punto
    const botonQuitar = document.createElement("button");
    botonQuitar.type = "button";
    botonQuitar.className = "puntos__quitar";
    botonQuitar.textContent = "×";
    botonQuitar.setAttribute("aria-label", `Eliminar punto de scroll del ${valor} %`);

    botonQuitar.addEventListener("click", function () {
        const puntos = Array.from(
            contenedorPuntosScroll.querySelectorAll(".puntos__item")
        );

        if (puntos.length > 1) {
            punto.remove();
            repartirPuntosScroll();
        }
    });

    punto.append(porcentaje, document.createTextNode("%"), botonQuitar);
    return punto;
}

const contenedorPuntosScroll = document.getElementById("puntos");
const btnAnadirPunto = document.getElementById("btn-anadir-punto");

// Puntos de scroll por defecto
const puntosPorDefecto = [0, 40, 80];
const MAX_PUNTOS_SCROLL = 20;

//Crea los puntos de scroll por defecto 
puntosPorDefecto.forEach(function (valor) {
    const nuevaPastilla = crearPunto(valor);
    contenedorPuntosScroll.insertBefore(nuevaPastilla, btnAnadirPunto);
});
//Añade el punto de scroll al hacer click en el botón "Añadir punto"
btnAnadirPunto.addEventListener("click", function () {

    const cantidadPuntos = contenedorPuntosScroll.querySelectorAll(".puntos__item").length;
    if (cantidadPuntos >= MAX_PUNTOS_SCROLL) {
        alert(`El máximo es ${MAX_PUNTOS_SCROLL} puntos de scroll.`);
        return;
    }
    const nuevaPastilla = crearPunto(0);
    contenedorPuntosScroll.insertBefore(nuevaPastilla, btnAnadirPunto);
    repartirPuntosScroll();
});

//Valida que al menos un tamaño de viewport esté seleccionado
const casillasViewport = document.querySelectorAll('input[name="viewport"]');

//Comprobar si hay alguna casilla marcada al cambiar el estado de una casilla
//en caso de que no haya ninguna marcada, se vuelve a marcar la casilla que se acaba de desmarcar
casillasViewport.forEach(function (casilla) {
    casilla.addEventListener("change", function () {
        const hayAlgunaMarcada = Array.from(casillasViewport).some(function (casilla) {
            return casilla.checked;
        });
        if (!hayAlgunaMarcada) {
            casilla.checked = true;
        }
    });
});

//======  PÁGINA 3  ========
//Bloque aislado con una función autoejecutable para evitar conflictos de variables con otras páginas

(() => {

    //Objeto para almacenar los datos de cada página (URL)
    let datos = Object.create(null);

    let paginaActual = '';

    //configuración inicial de puntos y tamaños de viewport
    let inicial = { puntos: [0, 40, 80], tamanos: ['desktop'] };
    let tipo = 'viewport';

    //Anchos de los tamaños de viewport
    const anchos = { desktop: '1440', tablet: '768', movil: '390' };

    //Función para clonar la configuración inicial
    function clonarInicial() { return { puntos: inicial.puntos.slice(), tamanos: inicial.tamanos.slice() }; }

    //Función para calcular la cantidad de capturas según la configuración de la página
    //Si el tipo es 'completa', se cuenta como 1 captura por tamaño; si es 'viewport', se cuenta como puntos * tamaños
    function cantidad(pagina) { return (tipo === 'completa' ? 1 : pagina.puntos.length) * pagina.tamanos.length; }
    //Intentar recuperar la configuración guardada en sessionStorage
    try {
        const guardado = JSON.parse(sessionStorage.getItem('webshot-configuracion-pag3'));
        if (guardado && guardado.datos && guardado.inicial && guardado.tipo) {
            datos = Object.assign(Object.create(null), guardado.datos);
            paginaActual = guardado.paginaActual;
            inicial = guardado.inicial;
            tipo = guardado.tipo;
        }
    } catch (error) { sessionStorage.removeItem('webshot-configuracion-pag3'); }

    //Elementos de la página 3
    let mapa = document.getElementById('pag3-mapa');
    let marcadores = document.getElementById('pag3-marcadores');
    let imagenVistaPrevia = document.getElementById('pag3-imagen');
    let textoVistaPrevia = document.querySelector('#pag3 .texto-vista');
    const vistasPrevias = new Map();
    let solicitudVistaPrevia = 0;
    let vistaPreviaActual = null;
    let lista = document.getElementById('pag3-puntos');
    let copiar = document.getElementById('pag3-copiar');
    let mensaje = document.getElementById('pag3-mensaje');
    let casillas = document.querySelectorAll('#pag3 input[type="checkbox"]');

    //Función para comprobar si la configuración de la página es igual a la configuración inicial
    function esInicial(pagina) {
        return pagina.puntos.join(',') === inicial.puntos.join(',') && pagina.tamanos.join(',') === inicial.tamanos.join(',');
    }

    async function cargarVistaPrevia(url) {

        //incrementamos el numero de solicitud al llamar a la función para distinguir solicitudes nuevas
        const solicitud = ++solicitudVistaPrevia;
        //Comprobamos si la vista previa esta guardada
        const guardada = vistasPrevias.get(url);

        //si ya existia la reutilizamos
        if (guardada) {
            vistaPreviaActual = guardada;
            imagenVistaPrevia.src = guardada.imagen;
            imagenVistaPrevia.hidden = false;
            textoVistaPrevia.textContent = 'Vista previa';
            return;
        }
        //Si no habia cista guardada mostramos mensaje mientras carga
        imagenVistaPrevia.hidden = true;
        vistaPreviaActual = null;
        textoVistaPrevia.textContent = 'Cargando vista previa...';

        try {
            //Petición para la captura de la vista previa
            const respuesta = await fetch('/api/vista-previa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ crawlId: crawlIdActual, url })
            });

            if (!respuesta.ok) {
                const error = await respuesta.json();
                throw new Error(error.error || 'No se pudo cargar la vista previa.');
            }
            //leemos la altura y lo pasamos a numero
            const alturaDocumento = Number(respuesta.headers.get('X-Preview-Document-Height'));
            //lo mismo con la altura del navegador
            const alturaViewport = Number(respuesta.headers.get('X-Preview-Viewport-Height'));

            //Comprobamos que ambos sean numeros validos
            if (
                !Number.isFinite(alturaDocumento) || alturaDocumento <= 0 ||
                !Number.isFinite(alturaViewport) || alturaViewport <= 0
            ) {
                throw new Error('El servidor no devolvió dimensiones válidas para la vista previa.');
            }

            //Blob permite trabajar con los datos binarios de la imagen
            const blob = await respuesta.blob();

            //si se ha hecho otra petición abandonamos
            if (solicitud !== solicitudVistaPrevia) {
                return;
            }

            //Url temporal para mostrar el blob como una imagen
            const imagen = URL.createObjectURL(blob);

            //Si la cache tiene mas de 20 vistas se borra la mas antigua
            if (vistasPrevias.size >= 20) {
                const [urlAntigua, vistaAntigua] = vistasPrevias.entries().next().value;
                URL.revokeObjectURL(vistaAntigua.imagen);
                vistasPrevias.delete(urlAntigua);
            }
            //Objeto con los datos para la vista
            const vista = {
                imagen,
                alturaDocumento, //altura de la captura
                alturaViewport  //altura del area visible del navegador
            };

            //guardamos la vista en la cache con su url 
            vistasPrevias.set(url, vista);
            vistaPreviaActual = vista; //vista activa
            imagenVistaPrevia.src = imagen;
            imagenVistaPrevia.hidden = false;
            textoVistaPrevia.textContent = 'Vista previa';
            actualizarPosicionesMarcadores();//recalculamos la posicion de las vistas

        } catch (error) {
            console.error('Error al cargar la vista previa:', error);
            //Solo se muestra el mensaje si sigue siendo la solicitud mas reciente
            if (solicitud === solicitudVistaPrevia) {
                textoVistaPrevia.textContent = error.message;
            }
        }
    }

    //Esta función recibe el porcentaje de desplazamiento del marcador
    function posicionMarcador(punto) {

        //si no hay vista previa no calculamos
        if (!vistaPreviaActual) return 0;

        const alturaDocumento = vistaPreviaActual.alturaDocumento;
        const alturaViewport = vistaPreviaActual.alturaViewport;
        //Maximo desplazamiento posible, si el documento es es mas alto que la pantalla es la diferencia entre ambos
        const maximoScroll = Math.max(0, alturaDocumento - alturaViewport);
        //Calculamos la posición con respecto al desplazamiento
        //Si el punto es 50 obtenemos el 50% del desplazamiento maximo
        const posicionScroll = maximoScroll * punto / 100;
        //Convertimos la posición de desplazamiento en un porcentaje respecto a la altura
        //devolvemos ese porcentaje para los marcadores
        return posicionScroll / alturaDocumento * 100;
    }

    //Función que actualiza la posición de los marcadores
    function actualizarPosicionesMarcadores() {

        //Obtenemos los elementos de los marcadores
        Array.from(marcadores.children).forEach(linea => {
            //Convertimos a número el atributo del porcentaje de desplazamiento
            const punto = Number(linea.dataset.punto);
            //Calculamos la posición vertical del marcador
            //la propiedad top establece su posición vertical
            linea.style.top = posicionMarcador(punto) + '%';
        });
    }

    // Refresca la pantalla después de cambiar los datos.
    function mostrar() {

        if (!datos[paginaActual]) return;

        let pagina = datos[paginaActual];

        pagina.puntos.sort(function (a, b) { return a - b; });

        document.getElementById('pag3-nombre').textContent = paginaActual;
        cargarVistaPrevia(paginaActual);
        document.getElementById('pag3-estado').textContent = esInicial(pagina) ? 'Por defecto' : 'Personalizada';
        lista.replaceChildren();
        marcadores.replaceChildren();

        //Crear la lista de puntos y los marcadores en el mapa
        pagina.puntos.forEach(function (punto, posicion) {

            let fila = document.createElement('li');
            let numero = document.createElement('input');

            numero.type = 'number'; numero.min = 0; numero.max = 100; numero.value = punto;
            numero.setAttribute('aria-label', 'Porcentaje del punto ' + (posicion + 1));

            //Función para cuando se modifica el campo númerico de un punto de scroll
            numero.onchange = function () {

                //Comprueba si el campo numérico tenía el foco antes de actualizar la lista.
                const conservarFoco = document.activeElement === numero;
                const valorAnterior = pagina.puntos[posicion];
                const valorNuevo = Number(numero.value);

                const cambioAceptado =
                    numero.value !== "" && cambiar(posicion, valorNuevo);

                const valorObjetivo = cambioAceptado ? valorNuevo : valorAnterior;

                mostrar();
                //Si el foco estaba en el campo antes de actualizarlo recupera
                if (conservarFoco) {
                    const campoActualizado = Array.from(
                        lista.querySelectorAll('input[type="number"]')
                    ).find(function (campo) {
                        return Number(campo.value) === valorObjetivo;
                    });
                    //Devuelve el foco
                    if (campoActualizado) {
                        campoActualizado.focus();
                    }
                }
            };
            // Botón para eliminar el punto de scroll, solo si hay más de uno
            let quitar = document.createElement('button');
            quitar.classList.add("boton-claro");
            quitar.textContent = 'Eliminar';
            quitar.onclick = function () {
                if (pagina.puntos.length === 1) { mensaje.textContent = 'Conserva al menos un punto.'; return; }
                pagina.puntos.splice(posicion, 1); mostrar();
            };
            fila.append(numero, ' %', quitar); lista.append(fila);

            //Crear el marcador en el mapa
            let linea = document.createElement('div');
            linea.className = 'linea';
            linea.dataset.punto = punto;
            linea.style.top = posicionMarcador(punto) + '%';

            let boton = document.createElement('button');
            boton.classList.add("boton-principal");
            boton.textContent = punto + '%';
            boton.setAttribute('aria-label', 'Punto ' + punto + ' %. Usa las flechas para moverlo');
            boton.onclick = function (evento) { evento.stopPropagation(); };

            let arrastrando = false;
            let nuevo = punto;
            boton.onpointerdown = function (evento) {

                if (!vistaPreviaActual || imagenVistaPrevia.hidden || evento.button !== 0) return;
                arrastrando = true;
                boton.setPointerCapture(evento.pointerId);
            };
            //Actualia el marcador mientras se arrastra
            boton.onpointermove = function (evento) {
                if (!arrastrando) return;
                const valorNuevo = porcentaje(evento.clientY);
                if (valorNuevo === null) return;

                nuevo = valorNuevo;
                linea.dataset.punto = nuevo;
                linea.style.top = posicionMarcador(nuevo) + '%';
                boton.textContent = nuevo + '%';
            };

            //Al soltar el marcador, se guarda la nueva posición
            boton.onpointerup = function () {
                if (!arrastrando) return;
                arrastrando = false; cambiar(posicion, nuevo);
                setTimeout(mostrar, 0);
            };
            boton.onpointercancel = function () { arrastrando = false; mostrar(); };

            //Permite mover el marcador con las flechas del teclado
            boton.onkeydown = function (evento) {

                if (evento.key !== 'ArrowUp' && evento.key !== 'ArrowDown') return;
                evento.preventDefault();
                let valor = punto + (evento.key === 'ArrowUp' ? -1 : 1);

                if (cambiar(posicion, valor)) {
                    mostrar();
                    marcadores.children[pagina.puntos.indexOf(valor)].querySelector('button').focus();
                }
            };
            linea.append(boton); marcadores.append(linea);
        });
        actualizarPosicionesMarcadores();

        //Actualizar las casillas de tamaños de viewport según la configuración de la página
        casillas.forEach(function (casilla) { casilla.checked = pagina.tamanos.includes(casilla.value); });

        //Actualizar el resumen de la página
        document.getElementById('pag3-resumen').textContent = (tipo === 'completa' ? '1 página completa × ' : pagina.puntos.length + ' puntos × ') + pagina.tamanos.length + ' tamaños = ' + cantidad(pagina) + ' capturas';

        //Actualizar el menú y la lista de páginas
        let menu = document.getElementById('pag3-paginas'); menu.replaceChildren();
        copiar.replaceChildren(new Option('Selecciona una página…', ''));
        let total = 0;

        for (let nombre in datos) {

            total += cantidad(datos[nombre]);
            let boton = document.createElement('button');
            const ruta = new URL(nombre).pathname;
            const textoRuta = document.createElement('span');
            textoRuta.className = 'ruta-pagina';
            textoRuta.textContent = ruta;

            const estadoPagina = document.createElement('span');
            estadoPagina.className = 'estado-pagina';
            estadoPagina.textContent = esInicial(datos[nombre]) ? 'Por defecto' : 'Personalizada';

            boton.append(textoRuta, estadoPagina);
            boton.classList.add("boton-claro");

            if (nombre === paginaActual) {
                boton.setAttribute('aria-current', 'page');
            }
            boton.onclick = function () { paginaActual = nombre; mensaje.textContent = ''; mostrar(); };
            menu.append(boton);

            if (nombre !== paginaActual) copiar.add(new Option(nombre, nombre));
        }

        document.getElementById('pag3-total').textContent = total + ' capturas en total';
        sessionStorage.setItem('webshot-configuracion-pag3', JSON.stringify({ datos, paginaActual, inicial, tipo }));
    }

    function porcentaje(posicionY) {
        if (!vistaPreviaActual || imagenVistaPrevia.hidden) return null;

        const rectangulo = imagenVistaPrevia.getBoundingClientRect();
        if (rectangulo.height <= 0) return null;

        const posicionEnImagen = Math.max(
            0,
            Math.min(rectangulo.height, posicionY - rectangulo.top)
        );
        const alturaDocumento = vistaPreviaActual.alturaDocumento;
        const maximoScroll = Math.max(
            0,
            alturaDocumento - vistaPreviaActual.alturaViewport
        );

        if (maximoScroll === 0) return 0;

        const posicionDocumento = posicionEnImagen / rectangulo.height * alturaDocumento;

        return Math.max(
            0,
            Math.min(100, Math.round(posicionDocumento / maximoScroll * 100))
        );
    }

    //Función para cambiar el valor de un punto de scroll
    function cambiar(posicion, valor) {

        let puntos = datos[paginaActual].puntos;

        if (!Number.isInteger(valor) || valor < 0 || valor > 100) {
            mensaje.textContent = 'Escribe un entero entre 0 y 100.'; return false;
        }

        if (puntos.includes(valor) && puntos[posicion] !== valor) {
            mensaje.textContent = 'Ese punto ya existe.'; return false;
        }
        puntos[posicion] = valor; mensaje.textContent = ''; return true;
    }

    //Función para añadir un nuevo punto de scroll
    function anadir(valor) {

        if (!Number.isInteger(valor) || valor < 0 || valor > 100) return;

        if (datos[paginaActual].puntos.includes(valor)) { mensaje.textContent = 'Ese punto ya existe.'; return; }
        if (datos[paginaActual].puntos.length >= MAX_PUNTOS_SCROLL) {
            mensaje.textContent = 'Máximo 20 puntos de scroll por página.';
            return;
        }
        datos[paginaActual].puntos.push(valor); mensaje.textContent = ''; mostrar();

    }
    mapa.onclick = function (evento) {
        if (evento.target.closest('button')) return;

        const valor = porcentaje(evento.clientY);
        if (valor !== null) anadir(valor);
    };

    //Formulario para añadir un punto manualmente
    document.getElementById('pag3-anadir').onsubmit = function (evento) {
        evento.preventDefault();
        let campo = document.getElementById('pag3-nuevo');
        if (campo.value !== '') anadir(Number(campo.value));
    };

    //Guarda los viewports de la pagina actual al cambiar el estado de las casillas
    casillas.forEach(function (casilla) {

        casilla.onchange = function () {
            let elegidos = [];
            casillas.forEach(function (opcion) { if (opcion.checked) elegidos.push(opcion.value); });
            if (elegidos.length) { datos[paginaActual].tamanos = elegidos; mensaje.textContent = ''; }
            else mensaje.textContent = 'Selecciona al menos un tamaño.';
            mostrar();
        };
    });

    //Botón para restaurar la configuración inicial de la página actual
    document.getElementById('pag3-restaurar').onclick = function () {

        datos[paginaActual] = clonarInicial();
        mensaje.textContent = ''; mostrar();
    };

    //Botón para copiar la configuración de otra página a la página actual
    copiar.onchange = function () {

        if (!copiar.value) return;
        datos[paginaActual].puntos = datos[copiar.value].puntos.slice();
        datos[paginaActual].tamanos = datos[copiar.value].tamanos.slice();
        mensaje.textContent = 'Configuración copiada.'; mostrar();
    };

    //Navegación entre páginas
    document.getElementById('btn-volver').addEventListener('click', () => mostrarPagina('pagina-1'));
    document.getElementById('pag3-volver').addEventListener('click', () => mostrarPagina('pag2'));


    //Función que prepara y valida la configuración antes de pasar de página
    async function prepararConfiguracionPorPagina() {

        mensajeFlujo.textContent = "";
        mensajeFlujo.hidden = true;

        //Obtiene las checkbox de las urls
        const filas = Array.from(tabla.querySelectorAll("tr")).filter(function (fila) {
            return fila.querySelector('input[type="checkbox"]').checked;
        });

        if (!validarSeleccionUrls(filas)) return false;

        //Obtiene los puntos de scroll
        const campos = Array.from(contenedorPuntosScroll.querySelectorAll(".puntos__valor"));
        const puntos = campos.map(function (campo) {
            return Number(campo.textContent.trim());
        });

        //Valida los puntos de scroll
        if (
            campos.length === 0 ||
            campos.some(function (campo) {
                return campo.textContent.trim() === "";
            }) ||
            puntos.some(function (punto) {
                return !Number.isInteger(punto) || punto < 0 || punto > 100;
            }) ||
            new Set(puntos).size !== puntos.length
        ) {
            alert("Los puntos deben ser enteros distintos entre 0 y 100.");
            return false;
        }

        //El id del rastreo debe ser valido
        if (!crawlIdActual) {
            alert("No hay un rastreo válido. Vuelve a analizar la web.");
            return false;
        }

        try {
            const respuesta = await fetch("/api/seleccion", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    crawlId: crawlIdActual,
                    urls: filas.map(function (fila) {
                        return fila.dataset.url;
                    })
                })
            });

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                alert(resultado.error || "No se pudo registrar la selección.");
                return false;
            }
        } catch (error) {
            console.error("Error al registrar la selección:", error);
            alert("No se pudo conectar con el servidor para registrar la selección.");
            return false;
        }

        // Los tamaños de viewport marcados
        const tamanos = Object.keys(anchos).filter(function (nombre) {
            return Array.from(casillasViewport).some(function (casilla) {
                return casilla.value === anchos[nombre] && casilla.checked;
            });
        });

        //Objeto con la configuración con puntos de scroll y viewports
        const nuevosIniciales = {
            puntos: puntos.sort(function (a, b) { return a - b; }),
            tamanos: tamanos
        };
        //Confifuración seleccionada en la página 2
        const nuevoTipo = document.querySelector('#pag2 input[name="tipo"]:checked').value;
        //Compara si se ha personalizado la configuración
        const cambiaron =
            JSON.stringify(nuevosIniciales) !== JSON.stringify(inicial) ||
            tipo !== nuevoTipo;

        //Actualiza con los nuevos valores
        inicial = nuevosIniciales;
        tipo = nuevoTipo;

        //Guarda los los datos para poder reutilizarlos
        const anteriores = datos;
        datos = Object.create(null);

        //Recorre las filas, si no ha cambiado la configuración conservalos datos
        //si ha cambiado se crea una configuración inicial nueva
        filas.forEach(function (fila) {
            const url = fila.dataset.url;
            datos[url] = !cambiaron && anteriores[url]
                ? anteriores[url]
                : clonarInicial();
        });

        if (!datos[paginaActual]) {
            paginaActual = Object.keys(datos)[0];
        }

        mensaje.textContent = tipo === "completa"
            ? "Página completa: se cuenta una captura por tamaño; los puntos de scroll solo se aplican al modo viewport."
            : "";

        mostrar();
        return true;
    }
    //Permite que la configuración este disponible globalmente
    window.prepararConfiguracionPorPagina = prepararConfiguracionPorPagina;
    //Añade el evento al botón de continuar
    document.getElementById("btn-continuar").addEventListener("click", async function () {
        if (await prepararConfiguracionPorPagina()) {
            mostrarPagina("pag3");
        }
    });
    //Al cargar la página, se restauran los datos guardados en sessionStorage
    contenedorPuntosScroll.querySelectorAll('.puntos__item').forEach(punto => punto.remove());
    inicial.puntos.forEach(valor => contenedorPuntosScroll.insertBefore(crearPunto(valor), btnAnadirPunto));
    casillasViewport.forEach(casilla => { casilla.checked = inicial.tamanos.some(nombre => anchos[nombre] === casilla.value); });
    document.querySelectorAll('#pag2 input[name="tipo"]').forEach(casilla => { casilla.checked = casilla.value === tipo; });
    mostrar();
    if (sessionStorage.getItem('paginaActual') === 'pag3' && !datos[paginaActual]) sessionStorage.setItem('paginaActual', 'pag2');

})(); //Fin del bloque aislado de la página 3

function firmaConfiguracion(config) {
    return JSON.stringify({
        crawlId: crawlIdActual,
        tipo: config.tipo,
        datos: config.datos
    });
}


// ===== RESTAURAR ESTADO AL RECARGAR =====

const filasGuardadas = sessionStorage.getItem("filasTabla");

if (filasGuardadas) {

    tabla.innerHTML = filasGuardadas;
    tabla.querySelectorAll("input[type='checkbox']").forEach(function (c) {
        c.addEventListener("change", actualizarContadores);
    });
    actualizarContadores();
}

//Recuperar la página actual de sessionStorage o usar "inicio" como valor predeterminado
const paginaGuardada = sessionStorage.getItem("paginaActual") || "inicio";
mostrarPagina(paginaGuardada, false);
history.replaceState({ pagina: paginaGuardada }, "", "#" + paginaGuardada);



//======  PAGINA 4   ======//
//Tarjetas de resultados, filtros y exportación

const listaResultados = document.getElementById("pag4-lista");
const archivos = document.getElementById("pag4");
const resumen = document.getElementById("pag4-resumen");
const filtro = document.getElementById("pag4-filtro");

//Botones de descarga y exportación
const descargarZip = document.getElementById("pag4-zip");
const botonExportar = document.getElementById("pag4-pdf");

//Botones de navegación
const botonAtras = document.getElementById("pag4-volver");

const botonGenerar = document.getElementById("pag3-generar");
const CLAVE_CONFIG_GENERADA = "webshot-config-generada";
let generacionEnCurso = false;

const nombresTamano = { desktop: "Desktop", tablet: "Tablet", movil: "Móvil" };

//Ancho en píxeles de cada tamaño, para mostrarlo en la información de las miniaturas
const anchosTamanoPx = { desktop: 1440, tablet: 768, movil: 390 };

//Orden en que se muestran los tamaños en la página 4 (y en el visor)
const ordenTamanos = ["desktop", "tablet", "movil"];

//Máximo de capturas por línea en cada tamaño (las que sobran pasan a la línea de abajo)
const maxPorFila = { desktop: 4, tablet: 6, movil: 6 };

//Constantes para la función de comparar dos capturas
const opcionesComparacion = []; //Almacena todas las capturas disponibles
const botonComparar = document.getElementById("pag4-comparar");
const botonLimpiarSeleccion = document.getElementById("pag4-limpiar-seleccion");
const estadoComparacion = document.getElementById("pag4-comparacion-estado");
const dialogoComparador = document.getElementById("pag4-comparador");
const botonCerrarComparador = document.getElementById("pag4-cierre-comparador");
const seleccionesComparacion = []; //Almacena solo las dos capturas elegidas para comparar

//Evento para el contenedor de resultado, se escuchan los cambios desde el contenedor
listaResultados.addEventListener("change", function (evento) {

    //Elemento que provoca el evento
    const casilla = evento.target;

    //Comprobamos que sea una casilla de comparar
    if (!casilla.matches(".pag4__comparar-checkbox")) return;

    //Pasamos a número el identificador de su casilla
    const id = Number(casilla.dataset.miniaturaId);

    //Comprobamos que sea numero y que sea valido
    if (!Number.isInteger(id) || !opcionesComparacion[id]) {

        casilla.checked = false;
        console.error("La miniatura seleccionada no tiene un identificador válido.");
        return;
    }

    //Si la casilla ha sido marcada dejamos comparar como mucho 2 capturas
    if (casilla.checked) {

        if (seleccionesComparacion.length === 2) {

            casilla.checked = false;
            estadoComparacion.textContent = "Puedes seleccionar como máximo dos capturas.";
            return;
        }

        seleccionesComparacion.push(id);

    } else {

        const indice = seleccionesComparacion.indexOf(id);
        if (indice !== -1) seleccionesComparacion.splice(indice, 1);
    }
    //Se actualiza el estado después de cada selección o deselección
    actualizarComparacion();
});


//Función para actualizar la comparación en función del número de capturas seleccionadas
function actualizarComparacion() {

    const cantidad = seleccionesComparacion.length;

    //Solo se activa el botón cuando se seleccionan dos capturas
    botonComparar.disabled = cantidad !== 2;

    //"Quitar selección" solo se puede pulsar si hay alguna casilla marcada
    botonLimpiarSeleccion.disabled = cantidad === 0;
    estadoComparacion.textContent = cantidad === 0
        ? "Selecciona dos capturas para compararlas."
        : `${cantidad} de dos capturas seleccionadas.`;

}

//Función para el boton de comparar
botonComparar.addEventListener("click", function () {

    if (seleccionesComparacion.length !== 2) return;

    const primera = opcionesComparacion[seleccionesComparacion[0]];
    const segunda = opcionesComparacion[seleccionesComparacion[1]];

    if (!primera || !segunda) {
        console.error("No se encontraron las dos opciones seleccionadas.");
        return;
    }

    //Mostramos los datos de las capturas

    document.getElementById("pag4-comparador-1").textContent =
        `${primera.url} · ${nombresTamano[primera.tamano]} · ${primera.etiqueta}`;

    document.getElementById("pag4-comparador-2").textContent =
        `${segunda.url} · ${nombresTamano[segunda.tamano]} · ${segunda.etiqueta}`;

    const contenedorPrimera =
        document.getElementById("pag4-comparador-captura-1");
    const imagenPrimera = document.createElement("img");
    imagenPrimera.src = primera.src;
    imagenPrimera.alt = `Captura ${primera.etiqueta} de ${primera.url}`;
    contenedorPrimera.replaceChildren(imagenPrimera);

    const contenedorSegunda =
        document.getElementById("pag4-comparador-captura-2");
    const imagenSegunda = document.createElement("img");
    imagenSegunda.src = segunda.src;
    imagenSegunda.alt = `Captura ${segunda.etiqueta} de ${segunda.url}`;
    contenedorSegunda.replaceChildren(imagenSegunda);

    //Abrimos la ventana de diálogo en formato modal
    //showModal() muestra el diálogo y bloquea la interacción
    //con el resto de la página hasta que se cierre
    dialogoComparador.showModal();
});

//Botón para cerrar el comparador
botonCerrarComparador.addEventListener("click", function () {

    dialogoComparador.close();
});
//Comportamiento para el cierre del comparador
dialogoComparador.addEventListener("close", desmarcarSeleccion);

//Botón para quitar la selección: desmarca todas las casillas sin tener que buscarlas
botonLimpiarSeleccion.addEventListener("click", function () {
    desmarcarSeleccion();

});

function desmarcarSeleccion() {
    listaResultados.querySelectorAll(".pag4__comparar-checkbox:checked").forEach(function (casilla) {
        casilla.checked = false;
    });

    seleccionesComparacion.length = 0;
    actualizarComparacion();

}

//Función para leer la configuración guardada en la pagina 3 desde sessionStorage y devolverla como un objeto
function leerConfigPag3() {

    const guardado = sessionStorage.getItem("webshot-configuracion-pag3");
    if (!guardado) return null;
    return JSON.parse(guardado);
}

//NUEVO Función para leer el resultado de la última generación de capturas guardado en sessionStorage
function leerResultado() {

    const guardado = sessionStorage.getItem("webshot-resultado");
    if (!guardado) {
        return null;
    }
    return JSON.parse(guardado);
}

//Función para crear las miniaturas de las capturas

function crearMiniatura(captura, url) {

    const opcion = document.createElement("div");
    opcion.className = "pag4__opcion";

    const figura = document.createElement("figure");
    figura.className = "pag4__miniatura";

    const pie = document.createElement("figcaption");
    pie.textContent = nombresTamano[captura.tamano] || captura.tamano;

    //Si la captura falló, mostramos el mensaje de error en lugar de la imagen
    if (captura.error) {
        const aviso = document.createElement("p");
        aviso.className = "pag4__error";
        aviso.textContent = captura.error;
        figura.append(aviso, pie);
        opcion.appendChild(figura);
        return opcion;
    }

    //NUEVO
    const src = captura.src || (
        captura.archivo
            ? `/capturas/${encodeURIComponent(captura.archivo)}`
            : null
    );

    if (!src) {
        const aviso = document.createElement("p");
        aviso.className = "pag4__error";
        aviso.textContent = "La captura no tiene una ruta de imagen disponible.";
        figura.append(aviso, pie);
        opcion.appendChild(figura);
        return opcion;
    }

    const indice = opcionesComparacion.length;

    opcionesComparacion.push({
        url: url,
        tamano: captura.tamano,
        etiqueta: captura.etiqueta,
        src: src
    });

    const imagen = document.createElement("img");
    imagen.src = src;
    imagen.alt = "Captura " + captura.etiqueta + " en " + pie.textContent;
    imagen.loading = "lazy";

    // NUEVOO Al hacer clic (o pulsar Enter) en la imagen, se abre en el visor ampliado
    imagen.tabIndex = 0;

    imagen.addEventListener("keydown", function (evento) {
        if (evento.key === "Enter") {
            abrirVisor(captura.src);
        }
    });

    //Al hacer clic en cualquier parte de la miniatura (imagen o barra azul), se abre el visor
    figura.addEventListener("click", function (evento) {
        //El botón de descarga no debe abrir el visor
        if (evento.target.closest(".pag4__descarga")) {
            return;
        }
        abrirVisor(captura.src);
    });

    const etiqueta = document.createElement("span");
    etiqueta.className = "pag4__etiqueta";
    etiqueta.textContent = captura.etiqueta;

    const descarga = document.createElement("a");
    descarga.className = "pag4__descarga boton-claro";
    descarga.href = src;
    descarga.download = captura.archivo;
    descarga.textContent = "⬇";
    descarga.title = "Descargar captura";
    descarga.setAttribute("aria-label", `Descargar captura ${captura.etiqueta}`);

    //Información extra dentro del pie: se despliega al pasar el ratón
    const anchoPx = anchosTamanoPx[captura.tamano];

    const extra = document.createElement("span");
    extra.className = "pag4__pie-extra";

    const lineaAncho = document.createElement("span");
    lineaAncho.textContent = anchoPx ? anchoPx + " px de ancho" : "";

    const lineaPunto = document.createElement("span");
    lineaPunto.textContent = captura.etiqueta === "Completa"
        ? "Página completa"
        : "Scroll al " + captura.etiqueta;

    const lineaAccion = document.createElement("span");
    lineaAccion.textContent = "🔍 Clic para ampliar";

    extra.append(lineaAncho, lineaPunto, lineaAccion);
    pie.append(extra);

    figura.append(imagen, etiqueta, descarga, pie);

    const labelComparar = document.createElement("label");
    labelComparar.className = "pag4__seleccion";

    const casilla = document.createElement("input");
    casilla.type = "checkbox";
    casilla.className = "pag4__comparar-checkbox";
    casilla.dataset.miniaturaId = String(indice);
    casilla.setAttribute(
        "aria-label",
        `Comparar captura ${captura.etiqueta}, ${pie.textContent}, ${url}`
    );
    labelComparar.append(casilla, " Comparar");
    opcion.append(figura, labelComparar);

    return opcion;
}


//Crea la tarjeta de una URL con todas sus capturas
function crearTarjetaResultado(pagina) {



    //Crear el elemento de tarjeta con la información de la URL, cantidad de capturas y miniaturas
    const tarjeta = document.createElement("article");
    tarjeta.className = "pag4__tarjeta";
    tarjeta.dataset.url = pagina.url.toLowerCase();

    //Contamos solo las capturas que salieron bien
    const correctas = pagina.capturas.filter(function (captura) {
        return !captura.error;
    }).length;

    tarjeta.innerHTML = `
        <div class="pag4__tarjeta-cabecera">
            <div class="pag4__info">
                <strong class="pag4__url"></strong>
            </div>
            <span class="pag4__contador"></span>
        </div>
        <div class="pag4__miniaturas"></div>`;

    tarjeta.querySelector(".pag4__url").textContent = pagina.url;
    tarjeta.querySelector(".pag4__contador").textContent = correctas + " capturas";

    const contenedor = tarjeta.querySelector(".pag4__miniaturas");

    //Una fila por cada tamaño: primero desktop, luego tablet y luego móvil
    ordenTamanos.forEach(function (tamano) {

        //Las capturas de este tamaño
        const capturasTamano = pagina.capturas.filter(function (captura) {
            return captura.tamano === tamano;
        });

        //Si no hay ninguna de este tamaño, no se crea la fila
        if (capturasTamano.length === 0) {
            return;
        }

        const grupo = document.createElement("section");
        grupo.className = "pag4__grupo";

        const titulo = document.createElement("h4");
        titulo.className = "pag4__grupo-titulo";
        titulo.textContent = nombresTamano[tamano] + " · " + anchosTamanoPx[tamano] + " px";

        const fila = document.createElement("div");
        fila.className = "pag4__fila pag4__fila--" + tamano;
        fila.style.setProperty("--columnas", Math.min(capturasTamano.length, maxPorFila[tamano]));

        capturasTamano.forEach(function (captura) {
            fila.appendChild(crearMiniatura(captura, pagina.url));
        });

        grupo.append(titulo, fila);
        contenedor.appendChild(grupo);
    });

    return { tarjeta: tarjeta, cantidad: correctas };
}


//Función para mostrar los resultados en la página 4, a partir de la última generación de capturas
function mostrarResultados() {

    //Al volver a dibujar las tarjetas, empezamos la comparación desde cero
    listaResultados.innerHTML = "";
    opcionesComparacion.length = 0;
    seleccionesComparacion.length = 0;
    actualizarComparacion();

    const resultado = leerResultado();
    if (!resultado) {
        resumen.textContent = "0 capturas · 0 páginas";
        return;
    }

    let totalCapturas = 0;

    resultado.paginas.forEach(function (pagina) {
        const creada = crearTarjetaResultado(pagina);
        listaResultados.appendChild(creada.tarjeta);
        totalCapturas += creada.cantidad;
    });

    resumen.textContent = totalCapturas + " capturas · " + resultado.paginas.length + " páginas";
}
async function generarCapturas({ reutilizar = false } = {}) {

    const config = leerConfigPag3();
    if (!config || Object.keys(config.datos).length === 0) {
        alert("No hay páginas configuradas para capturar.");
        return false;
    }

    if (generacionEnCurso) return false;

    const firmaActual = firmaConfiguracion(config);
    const resultadoGuardado = sessionStorage.getItem("webshot-resultado");
    if (reutilizar && resultadoGuardado && sessionStorage.getItem(CLAVE_CONFIG_GENERADA) === firmaActual) {
        return true;
    }
    generacionEnCurso = true;


    const pantallaGenerando = document.getElementById("pantalla-generando");

    //Desactivamos el botón mientras se generan, para que no se pulse dos veces
    const textoOriginal = botonGenerar.textContent;
    botonGenerar.disabled = true;
    botonGenerar.textContent = "Generando capturas…";
    pantallaGenerando.hidden = false;

    try {
        const respuesta = await fetch("/api/generar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ crawlId: crawlIdActual, tipo: config.tipo, datos: config.datos })
        });

        //Si la ruta todavía no existe en el servidor (404), avisamos con un mensaje claro
        if (respuesta.status === 404) {
            throw new Error("la generación de capturas todavía no está disponible en el servidor.");
        }

        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(resultado.error || "Error al generar las capturas");
        }

        sessionStorage.setItem("webshot-resultado", JSON.stringify(resultado));
        sessionStorage.setItem(CLAVE_CONFIG_GENERADA, firmaActual);
        return true;
    } catch (error) {
        alert("No se pudieron generar las capturas: " + error.message);
        return false;
    } finally {
        generacionEnCurso = false;
        pantallaGenerando.hidden = true;
        botonGenerar.disabled = false;
        botonGenerar.textContent = textoOriginal;
    }


}
//Botón para generar las capturas: envía la configuración al servidor y muestra el resultado en la página 4
botonGenerar.addEventListener("click", async function () {
    //Genera de nuevo explicitamente
    if (await generarCapturas()) {
        mostrarResultados();
        mostrarPagina("pag4");

    }

});

//Filtro paralas tarjetas de resultados según la URL
filtro.addEventListener("input", function () {

    const texto = filtro.value.trim().toLowerCase();

    listaResultados.querySelectorAll(".pag4__tarjeta").forEach(function (tarjeta) {
        tarjeta.hidden = !tarjeta.dataset.url.includes(texto);
    });
});


//Botón para volver a la página 3
botonAtras.addEventListener("click", function () {
    mostrarPagina("pag3");
});

//====== NUEVO  VISOR AMPLIADO  ======//
//Muestra una captura en grande, con flechas para pasar a la anterior o a la siguiente

const visor = document.getElementById("visor");
const visorImagen = document.getElementById("visor-imagen");
const visorTitulo = document.getElementById("visor-titulo");
const visorContador = document.getElementById("visor-contador");
const visorDescargar = document.getElementById("visor-descargar");
const visorAnterior = document.getElementById("visor-anterior");
const visorSiguiente = document.getElementById("visor-siguiente");
const visorCerrar = document.getElementById("visor-cerrar");

//Lista de capturas que se pueden recorrer en el visor, y cuál se está viendo
let capturasVisor = [];
let posicionVisor = 0;

//Abre el visor en la captura pulsada
function abrirVisor(src) {
    const resultado = leerResultado();
    if (!resultado) {
        return;
    }

    //Juntamos en una sola lista las capturas correctas de las tarjetas que se ven (respetando el filtro)
    const texto = filtro.value.trim().toLowerCase();
    capturasVisor = [];

    resultado.paginas.forEach(function (pagina) {
        if (!pagina.url.toLowerCase().includes(texto)) {
            return;
        }
        //Mismo orden que en pantalla: desktop, tablet y móvil
        ordenTamanos.forEach(function (tamano) {
            pagina.capturas.forEach(function (captura) {
                if (captura.tamano === tamano && !captura.error) {
                    capturasVisor.push({ ...captura, url: pagina.url });
                }
            });
        });
    });

    const posicion = capturasVisor.findIndex(function (captura) {
        return captura.src === src;
    });
    if (posicion === -1) {
        return;
    }

    mostrarEnVisor(posicion);
    visor.showModal();
}

//Pone en el visor la captura de esa posición
function mostrarEnVisor(posicion) {
    posicionVisor = posicion;
    const captura = capturasVisor[posicion];
    const nombreTamano = nombresTamano[captura.tamano] || captura.tamano;

    visorImagen.src = captura.src;
    visorImagen.alt = "Captura " + captura.etiqueta + " en " + nombreTamano + " de " + captura.url;
    visorTitulo.textContent = captura.url + " · " + nombreTamano + " · " + captura.etiqueta;
    visorContador.textContent = (posicion + 1) + " / " + capturasVisor.length;
    visorDescargar.href = captura.src;
    visorDescargar.download = captura.archivo;

    //Desactiva las flechas cuando no hay anterior o siguiente
    visorAnterior.disabled = posicion === 0;
    visorSiguiente.disabled = posicion === capturasVisor.length - 1;
}
//Flechas para pasar de una captura a otra
visorAnterior.addEventListener("click", function () {
    if (posicionVisor > 0) {
        mostrarEnVisor(posicionVisor - 1);
    }
});

visorSiguiente.addEventListener("click", function () {
    if (posicionVisor < capturasVisor.length - 1) {
        mostrarEnVisor(posicionVisor + 1);
    }
});

//Flechas del teclado (la tecla Esc ya cierra el visor por sí sola)
visor.addEventListener("keydown", function (evento) {
    if (evento.key === "ArrowLeft") {
        visorAnterior.click();
    }
    if (evento.key === "ArrowRight") {
        visorSiguiente.click();
    }
});

//Botón de cerrar
visorCerrar.addEventListener("click", function () {
    visor.close();
});

//Cerrar al hacer clic en el fondo oscuro, fuera del contenido
visor.addEventListener("click", function (evento) {
    if (evento.target === visor) {
        visor.close();
    }
});

//Al cargar la página, se muestran los resultados si ya hay una configuración guardada
mostrarResultados();

async function pedirCaptura(url, tamano) {
    const respuesta = await fetch("/api/captura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url, tamano: tamano })
    });

    const datos = await respuesta.json();

    if (!respuesta.ok) {
        throw new Error(datos.error || "Error al hacer la captura");
    }

    return datos.imagen;
}
//Función para la descarga del archivo
async function descargarArchivo(ruta, nombre) {

    //Recupera el resultado de la generación de capturas
    const guardado = sessionStorage.getItem("webshot-resultado");

    if (!guardado) {
        throw new Error("Primero genera las capturas.");
    }
    //Guardamos el resultado a JSON
    let resultado;
    try {
        resultado = JSON.parse(guardado);
    } catch (error) {
        throw new Error("No se pudo leer el resultado de la generación.");
    }
    //Comprueba el identificador de la generación
    if (typeof resultado.id !== "string" || resultado.id === "") {
        throw new Error("El resultado no contiene un identificador de generación válido.");
    }

    //Realiza la petición al servidor y manda el id en formato json
    const respuesta = await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: resultado.id })
    });

    if (!respuesta.ok) {
        const datos = await respuesta.json();
        throw new Error(datos.error || "Error en la descarga");
    }
    //Convierte el contenido en un Blob
    const blob = await respuesta.blob();

    //Elemento html <a> para iniciar la descarga 
    const enlace = document.createElement("a");

    //Url para el blob que permite acceder al archivo generado
    enlace.href = URL.createObjectURL(blob);
    //Se le asigna el nombre al archivo
    enlace.download = nombre;
    //Simula un click en el enlace para iniciar la descarga
    enlace.click();

    //Libera la url
    URL.revokeObjectURL(enlace.href);
}

descargarZip.addEventListener("click", async function () {
    try {
        await descargarArchivo("/api/zip", "capturas.zip");
    } catch (error) {
        alert("No se pudo descargar el ZIP: " + error.message);
    }
});

botonExportar.addEventListener("click", async function () {
    try {
        await descargarArchivo("/api/pdf", "capturas.pdf");
    } catch (error) {
        alert("No se pudo exportar el PDF: " + error.message);
    }
});