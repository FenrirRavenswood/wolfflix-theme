const pdfjsPath = path => new URL(`vendor/pdfjs/${path}`, import.meta.url).toString()

import './vendor/pdfjs/pdf.mjs'
const pdfjsLib = globalThis.pdfjsLib
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsPath('pdf.worker.mjs')

const fetchText = async url => await (await fetch(url)).text()

// https://raw.githubusercontent.com/mozilla/pdf.js/refs/tags/v5.5.207/web/text_layer_builder.css
const textLayerBuilderCSS = await fetchText(pdfjsPath('text_layer_builder.css'))

// https://raw.githubusercontent.com/mozilla/pdf.js/refs/tags/v5.5.207/web/annotation_layer_builder.css
const annotationLayerBuilderCSS = await fetchText(pdfjsPath('annotation_layer_builder.css'))

/* WolfFlix : rendu des pages en avance et en mémoire.
   foliate dessinait chaque page seulement au moment de l'afficher : la page restait blanche pendant
   ce temps (plusieurs secondes pour une page scannée). Ici :
   - chaque page dessinée est gardée (10 au plus) et réaffichée instantanément ;
   - les pages suivantes sont dessinées d'avance, une à la fois, quand le navigateur est libre ;
   - sinon un aperçu rapide (basse définition) s'affiche tout de suite, puis la page nette. */
const MAX_IMAGES = 10
const images = new Map() // « page@échelle » → Promise<canvas>
let derniereZoom = null
const cleImage = (n, scale) => n + '@' + scale.toFixed(3)
const dessiner = (page, scale) => {
    const k = cleImage(page.pageNumber, scale)
    if (images.has(k)) {
        const p = images.get(k)
        images.delete(k); images.set(k, p) // plus récente
        return p
    }
    const p = (async () => {
        const viewport = page.getViewport({ scale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
        return canvas
    })()
    images.set(k, p)
    p.catch(() => images.delete(k))
    while (images.size > MAX_IMAGES) {
        const [vieille, v] = images.entries().next().value
        images.delete(vieille)
        v.then(c => { c.width = 0; c.height = 0 }).catch(() => {})
    }
    return p
}
const copier = (source, l, h) => {
    const c = document.createElement('canvas')
    c.width = Math.round(l)
    c.height = Math.round(h)
    c.getContext('2d').drawImage(source, 0, 0, c.width, c.height)
    return c
}
// File de dessin à l'avance : une page à la fois, pour ne jamais gêner la page affichée
let fileAvance = Promise.resolve()
export const dessinerAvance = (pdf, numero) => {
    if (!derniereZoom || numero < 1 || numero > pdf.numPages) return
    const scale = derniereZoom * devicePixelRatio
    if (images.has(cleImage(numero, scale))) return
    fileAvance = fileAvance.then(() => new Promise(ok => (globalThis.requestIdleCallback || setTimeout)(ok, { timeout: 800 })))
        .then(() => pdf.getPage(numero)).then(page => dessiner(page, scale)).catch(() => {})
}

const render = async (page, doc, zoom) => {
    derniereZoom = zoom
    const scale = zoom * devicePixelRatio
    doc.documentElement.style.transform = `scale(${1 / devicePixelRatio})`
    doc.documentElement.style.transformOrigin = 'top left'
    doc.documentElement.style.setProperty('--scale-factor', scale)
    const viewport = page.getViewport({ scale })
    const cible = doc.querySelector('#canvas')
    const poser = canvas => cible.replaceChildren(doc.adoptNode(copier(canvas, viewport.width, viewport.height)))

    const k = cleImage(page.pageNumber, scale)
    if (!images.has(k)) {
        // Page pas encore prête : une version déjà dessinée à une autre taille, sinon un aperçu rapide
        const autre = [...images.keys()].find(x => x.startsWith(page.pageNumber + '@'))
        const apercu = autre ? images.get(autre) : (async () => {
            const v = page.getViewport({ scale: Math.min(scale, 0.5) })
            const c = document.createElement('canvas')
            c.width = Math.round(v.width); c.height = Math.round(v.height)
            await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise
            return c
        })()
        let net = false
        apercu.then(c => { if (!net) poser(c) }).catch(() => {})
        const c = await dessiner(page, scale)
        net = true
        poser(c)
    } else {
        poser(await dessiner(page, scale))
    }

    const container = doc.querySelector('.textLayer')
    const textLayer = new pdfjsLib.TextLayer({
        textContentSource: await page.streamTextContent(),
        container, viewport,
    })
    await textLayer.render()

    // hide "offscreen" canvases appended to docuemnt when rendering text layer
    // https://github.com/mozilla/pdf.js/blob/642b9a5ae67ef642b9a8808fd9efd447e8c350e2/web/pdf_viewer.css#L51-L58
    for (const canvas of document.querySelectorAll('.hiddenCanvasElement'))
        Object.assign(canvas.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            width: '0',
            height: '0',
            display: 'none',
        })

    // fix text selection
    // https://github.com/mozilla/pdf.js/blob/642b9a5ae67ef642b9a8808fd9efd447e8c350e2/web/text_layer_builder.js#L105-L107
    const endOfContent = document.createElement('div')
    endOfContent.className = 'endOfContent'
    container.append(endOfContent)
    // TODO: this only works in Firefox; see https://github.com/mozilla/pdf.js/pull/17923
    container.onpointerdown = () => container.classList.add('selecting')
    container.onpointerup = () => container.classList.remove('selecting')

    const div = doc.querySelector('.annotationLayer')
    const linkService = {
        goToDestination: () => {},
        getDestinationHash: dest => JSON.stringify(dest),
        addLinkAttributes: (link, url) => link.href = url,
    }
    await new pdfjsLib.AnnotationLayer({ page, viewport, div, linkService })
        .render({ annotations: await page.getAnnotations() })
}

const renderPage = async (page, getImageBlob) => {
    const viewport = page.getViewport({ scale: 1 })
    if (getImageBlob) {
        const canvas = document.createElement('canvas')
        canvas.height = viewport.height
        canvas.width = viewport.width
        const canvasContext = canvas.getContext('2d')
        await page.render({ canvasContext, viewport }).promise
        return new Promise(resolve => canvas.toBlob(resolve))
    }
    const src = URL.createObjectURL(new Blob([`
        <!DOCTYPE html>
        <html lang="en">
        <meta charset="utf-8">
        <meta name="viewport" content="width=${viewport.width}, height=${viewport.height}">
        <style>
        html, body {
            margin: 0;
            padding: 0;
        }
        /* WolfFlix : pas d'éclair blanc pendant qu'une page se dessine (la page elle-même a son fond blanc) */
        html { background: #1b1b1f; }
        /*
        https://github.com/mozilla/pdf.js/commit/bd05b255fabfc313b194bfe9a17ccded4d90fb5a
        */
        :root {
          --user-unit: 1;
          --total-scale-factor: calc(var(--scale-factor) * var(--user-unit));
          --scale-round-x: 1px;
          --scale-round-y: 1px;
        }
        ${textLayerBuilderCSS}
        ${annotationLayerBuilderCSS}
        </style>
        <div id="canvas"></div>
        <div class="textLayer"></div>
        <div class="annotationLayer"></div>
    `], { type: 'text/html' }))
    const onZoom = ({ doc, scale }) => render(page, doc, scale)
    return { src, onZoom }
}

const makeTOCItem = item => ({
    label: item.title,
    href: JSON.stringify(item.dest),
    subitems: item.items.length ? item.items.map(makeTOCItem) : null,
})

export const makePDF = async file => {
    const transport = new pdfjsLib.PDFDataRangeTransport(file.size, [])
    transport.requestDataRange = (begin, end) => {
        file.slice(begin, end).arrayBuffer().then(chunk => {
            transport.onDataRange(begin, chunk)
        })
    }
    const pdf = await pdfjsLib.getDocument({
        range: transport,
        cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.5.207/cmaps/', // WolfFlix : servi par jsDelivr (moins de fichiers dans le dépôt)
        standardFontDataUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.5.207/standard_fonts/',
        // WolfFlix : décodeurs des images JPEG 2000 / JBIG2 (PDF scannés) et profils de couleur.
        // Sans eux, les pages scannées restent blanches.
        wasmUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.5.207/wasm/',
        iccUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.5.207/iccs/',
        isEvalSupported: false,
        rangeChunkSize: 262144, // WolfFlix : morceaux de 256 Ko (moins d'allers-retours avec le serveur)
    }).promise

    const book = { rendition: { layout: 'pre-paginated' } }

    const { metadata, info } = await pdf.getMetadata() ?? {}
    // TODO: for better results, parse `metadata.getRaw()`
    book.metadata = {
        title: metadata?.get('dc:title') ?? info?.Title,
        author: metadata?.get('dc:creator') ?? info?.Author,
        contributor: metadata?.get('dc:contributor'),
        description: metadata?.get('dc:description') ?? info?.Subject,
        language: metadata?.get('dc:language'),
        publisher: metadata?.get('dc:publisher'),
        subject: metadata?.get('dc:subject'),
        identifier: metadata?.get('dc:identifier'),
        source: metadata?.get('dc:source'),
        rights: metadata?.get('dc:rights'),
    }

    const outline = await pdf.getOutline()
    book.toc = outline?.map(makeTOCItem)

    const cache = new Map()
    book.sections = Array.from({ length: pdf.numPages }).map((_, i) => ({
        id: i,
        load: async () => {
            const cached = cache.get(i)
            if (cached) return cached
            const url = await renderPage(await pdf.getPage(i + 1))
            cache.set(i, url)
            return url
        },
        size: 1000,
    }))
    book.isExternal = uri => /^\w+:/i.test(uri)
    book.resolveHref = async href => {
        const parsed = JSON.parse(href)
        const dest = typeof parsed === 'string'
            ? await pdf.getDestination(parsed) : parsed
        const index = await pdf.getPageIndex(dest[0])
        return { index }
    }
    book.splitTOCHref = async href => {
        const parsed = JSON.parse(href)
        const dest = typeof parsed === 'string'
            ? await pdf.getDestination(parsed) : parsed
        const index = await pdf.getPageIndex(dest[0])
        return [index, null]
    }
    book.getTOCFragment = doc => doc.documentElement
    // WolfFlix : prépare les pages qui suivent (et la précédente) : téléchargées puis dessinées d'avance,
    // pour que tourner la page soit instantané
    book.precharger = (index, n = 5, essai = 0) => {
        // Taille d'affichage pas encore connue (toute première page) : on réessaie un peu plus tard
        if (!derniereZoom) { if (essai < 10) setTimeout(() => book.precharger(index, n, essai + 1), 700); return }
        for (let k = index + 1; k <= index + n && k < pdf.numPages; k++) dessinerAvance(pdf, k + 1)
        if (index > 0) dessinerAvance(pdf, index)
    }
    book.getCover = async () => renderPage(await pdf.getPage(1), true)
    book.destroy = () => pdf.destroy()
    return book
}
