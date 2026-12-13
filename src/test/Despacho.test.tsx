//@vitest-environment jsdom
import { expect, test, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Despacho from "../Paginas/Despacho";
import { regionesChile } from "../datos/regiones";

const sesion = { id: 1, nombre: "Silvio", email: "silvio@sonidovivo.cl", rol: "Cliente" };

const boleta = {
    id: 1,
    usuarioId: 1,
    nombreCliente: "Silvio",
    emailCliente: "silvio@sonidovivo.cl",
    total: 259980,
    estado: "PENDIENTE",
    fechaCreacion: "2026-12-10T12:00:00",
    items: [{ productoId: 7, nombreProducto: "Guitarra Eléctrica Les Paul", precioUnitario: 259980, cantidad: 1, subtotal: 259980 }]
};

function respuesta(datos: unknown, estado = 200) {
    return new Response(JSON.stringify(datos), { status: estado, headers: { "Content-Type": "application/json" } });
}

// Simula el gateway: la boleta sale del servicio de boletas y el despacho todavía no existe.
function servirGateway(opciones: { boleta?: unknown; estadoBoleta?: number; despacho?: unknown; estadoDespacho?: number; alGuardar?: (cuerpo: any) => void } = {}) {
    const simulacion = vi.fn(async (url: string | URL, init?: RequestInit) => {
        const ruta = String(url);

        if (ruta.includes("/api/despachos/pedido/")) {
            return opciones.despacho
                ? respuesta(opciones.despacho)
                : respuesta({ motivo: "sin despacho" }, opciones.estadoDespacho ?? 404);
        }
        if (ruta.includes("/api/despachos") && init?.method === "POST") {
            opciones.alGuardar?.(JSON.parse(String(init.body)));
            return respuesta({ id: 9 }, 201);
        }
        if (ruta.includes("/api/pedidos/")) {
            return respuesta(opciones.boleta ?? boleta, opciones.estadoBoleta ?? 200);
        }
        return respuesta({ motivo: "ruta no simulada" }, 404);
    });

    vi.stubGlobal("fetch", simulacion);
    return simulacion;
}

// Se envia el formulario con submit directo: la validacion que se prueba es la del componente
// (mensajes en pantalla), no la del navegador (atributos required).
function enviarFormulario() {
    const boton = screen.getByRole("button", { name: /Guardar datos de despacho/i });
    fireEvent.submit(boton.closest("form") as HTMLFormElement);
}

function montar() {
    return render(
        <MemoryRouter initialEntries={["/despacho/1"]}>
            <Routes>
                <Route path="/despacho/:id" element={<Despacho />} />
                <Route path="/compra-exitosa/:id" element={<p>comprobante del pedido</p>} />
                <Route path="/login" element={<p>formulario de login</p>} />
                <Route path="/catalogo" element={<p>catálogo</p>} />
            </Routes>
        </MemoryRouter>
    );
}

beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("sesion", JSON.stringify(sesion));
});

test("Prueba 15: el despacho pide sesión y muestra el costo de envío según el tipo de entrega", async () => {
    servirGateway();

    const { unmount } = render(
        <MemoryRouter initialEntries={["/despacho/1"]}>
            <Routes><Route path="/despacho/:id" element={<Despacho />} /></Routes>
        </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText(/Pedido #1/).textContent).toContain("Pedido #1"));
    unmount();

    localStorage.clear();
    servirGateway();
    const sinSesion = render(
        <MemoryRouter initialEntries={["/despacho/1"]}>
            <Routes><Route path="/despacho/:id" element={<Despacho />} /></Routes>
        </MemoryRouter>
    );
    expect(screen.getByText("Inicia sesión para continuar.").textContent).toBe("Inicia sesión para continuar.");
    sinSesion.unmount();

    // Con sesión y entrega a domicilio: el envío se suma al total del pedido.
    localStorage.setItem("sesion", JSON.stringify(sesion));
    servirGateway();
    const conSesion = montar();
    await waitFor(() => expect(screen.getByText(/Pedido #1/)).toBeTruthy());
    expect(screen.getByText(/Envío: \$4\.990/).textContent).toContain("4.990");

    // Al cambiar a retiro en tienda el envío pasa a "Sin costo".
    fireEvent.click(screen.getByLabelText(/Retiro en tienda/i));
    await waitFor(() => expect(screen.getByText(/Envío: Sin costo/).textContent).toContain("Sin costo"));
    expect(screen.getByText(/Retiras en la tienda/)).toBeTruthy();
    conSesion.unmount();
});

test("Prueba 16: el despacho valida el formulario y no deja guardar con datos incompletos", async () => {
    servirGateway();
    montar();
    await waitFor(() => expect(screen.getByText(/Pedido #1/)).toBeTruthy());

    // Domicilio sin región, comuna ni dirección.
    fireEvent.change(screen.getByLabelText(/Nombre del destinatario/i), { target: { value: "Silvio" } });
    fireEvent.change(screen.getByLabelText(/^Teléfono/i), { target: { value: "912345678" } });
    enviarFormulario();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Para entrega a domicilio completa región, comuna y dirección."));

    // Teléfono con letras: el formato se rechaza.
    const region = regionesChile[0];
    fireEvent.change(screen.getByLabelText(/Región \*/), { target: { value: region.id } });
    fireEvent.change(screen.getByLabelText(/Comuna \*/), { target: { value: region.comunas[0] } });
    fireEvent.change(screen.getByLabelText(/Dirección \*/), { target: { value: "Av. Siempre Viva 742" } });
    fireEvent.change(screen.getByLabelText(/^Teléfono/i), { target: { value: "no-es-telefono" } });
    enviarFormulario();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Ingresa un teléfono válido."));
});

test("Prueba 17: con datos válidos el despacho se registra en el servicio y lleva al comprobante", async () => {
    const enviados: any[] = [];
    servirGateway({ alGuardar: (cuerpo) => enviados.push(cuerpo) });
    montar();
    await waitFor(() => expect(screen.getByText(/Pedido #1/)).toBeTruthy());

    const region = regionesChile[0];
    fireEvent.change(screen.getByLabelText(/Nombre del destinatario/i), { target: { value: "Silvio González" } });
    fireEvent.change(screen.getByLabelText(/^Teléfono/i), { target: { value: "+56 9 1234 5678" } });
    fireEvent.change(screen.getByLabelText(/Región \*/), { target: { value: region.id } });
    fireEvent.change(screen.getByLabelText(/Comuna \*/), { target: { value: region.comunas[0] } });
    fireEvent.change(screen.getByLabelText(/Dirección \*/), { target: { value: "Av. Siempre Viva 742" } });
    fireEvent.change(screen.getByLabelText(/Referencia/i), { target: { value: "Casa azul" } });
    enviarFormulario();

    await waitFor(() => expect(screen.getByText("comprobante del pedido")).toBeTruthy());

    expect(enviados.length).toBe(1);
    const despacho = enviados[0];
    expect(despacho.pedidoId).toBe(1);
    expect(despacho.tipoEntrega).toBe("DOMICILIO");
    expect(despacho.nombre).toBe("Silvio González");
    expect(despacho.comuna).toBe(region.comunas[0]);
    expect(despacho.costoEnvio).toBe(4990);
    expect(despacho.region).toBe(region.nombre);
});

test("Prueba 18: un pedido de otra persona no se puede editar y un pedido inexistente avisa", async () => {
    // La boleta pertenece al usuario 99, la sesión es del usuario 1.
    servirGateway({ boleta: { ...boleta, usuarioId: 99 } });
    const ajeno = montar();
    await waitFor(() => expect(screen.getByText("No tienes permiso para acceder a este pedido.")).toBeTruthy());
    expect(screen.queryByRole("button", { name: /Guardar datos de despacho/i })).toBeNull();
    ajeno.unmount();

    // El servicio responde 404: no existe la boleta.
    servirGateway({ estadoBoleta: 404 });
    montar();
    await waitFor(() => expect(screen.getByText("No se encontró el pedido.")).toBeTruthy());
    expect(screen.getByRole("button", { name: /Volver al catálogo/i })).toBeTruthy();
});
