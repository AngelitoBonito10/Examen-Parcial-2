# Object-Order Graphics Pipeline - WebGPU

Implementación completa de un pipeline de gráficos 3D usando **WebGPU** con interfaz interactiva similar a la de tus compañeros.

## ✨ Características

- ✅ **WebGPU** renderizado GPU directo
- ✅ **Geometrías procedurales**: Cube y Sphere
- ✅ **Sliders interactivos**: Ka, Kd, Ks, Shininess
- ✅ **Control de luz**: Posición XYZ ajustable
- ✅ **Auto-rotate**: Rotación automática del modelo
- ✅ **Selector de colores**: Objeto y luz
- ✅ **Carga de texturas**: Drag-drop
- ✅ **Controles de mouse**: Rotación Arcball + Zoom

## 🚀 Instalación

```bash
npm install
npm run dev
```

Se abrirá automáticamente en `http://localhost:5173`

## 🎮 Controles

### Mouse
- **Arrastrar**: Rotación Arcball
- **Scroll**: Zoom In/Out

### Interfaz
- **Botones**: Cambiar geometría
- **Sliders**: Ajustar material y luz
- **Colores**: Selector RGB
- **Auto-rotate**: Rotación automática

## 📁 Estructura

```
src/
├── main.ts           - Aplicación principal
├── shader.wgsl       - Shaders WebGPU
├── geometries.ts     - Generadores de Cube/Sphere
├── camera.ts         - Control de cámara
├── math.ts           - Librería matemática
└── style.css         - Estilos
```

## 🛠️ Build

```bash
npm run build
```

Genera carpeta `dist/` lista para producción.

## 📝 Notas

- Requiere navegador con soporte WebGPU
- Chrome 113+, Edge 113+, Firefox (experimental)
- Código totalmente tipado con TypeScript
