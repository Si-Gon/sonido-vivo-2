//@vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CompraExitosa from "../Paginas/CompraExitosa";

function respuesta(datos: unknown, estado = 200) {
    return new Response(JSON.stringify(datos), { status: estado, headers: { "Content-Type": "application/json" } });
}

const boleta = {
    id: 12,
    usuarioId: 1,
    nombreCliente: "Silvio",
    emailCliente: "silvio@sonidovivo.cl",
    total: 259980,
    estado: "PENDIENTE",
    fechaCreacion: "2026-12-10T12:00:00",
    items: [
        { productoId: 7, nombreProducto: "Guitarra Eléctrica Les Paul", precioUnitario: 259980, cantidad: 1, subtotal: 259980 }
    ]
};

const despachoDomicilio = {
    id: 4,
    pedidoId: 12,
    tipoEntrega: "DOMICILIO",
    nombre: "Silvio González",
    telefono: "+56 9 1234 5678",
    region: "Valparaíso",
    comuna: "Viña del Mar",
    direccion: "Av. Libertad 1348",
    referencia: "Casa azul",
    costoEnvio: 4990
};

function servirGateway(opciones: { boleta?: unknown; estadoBoleta?: number; despacho?: unknown } = {}) {
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => {
        const ruta = String(url);
        if (ruta.includes("/api/despachos/pedido/")) {
            return opciones.despacho === null ? respuesta({}, 404) : respuesta(opciones.despacho ?? despachoDomicilio);
        }
        return respuesta(opciones.boleta ?? boleta, opciones.estadoBoleta ?? 200);
    }));
}

function montar(id: string) {
    return render(
        <MemoryRouter initialEntries={[`/compra-exitosa/${id}`]}>
            <Routes><Route path="/compra-exitosa/:id" element={<CompraExitosa />} /></Routes>
        </MemoryRouter>
    );
}

test("Prueba 22: el comprobante muestra el numero de pedido, el estado, los productos y el total", async () => {
    servirGateway();
    montar("12");

    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Compra realizada"));

    expect(screen.getByText(/#12/).textContent).toContain("#12");
    expect(screen.getByText("Pendiente de despacho").textContent).toBe("Pendiente de despacho");

    // Fila de la tabla con el producto comprado.
    expect(screen.getByText("Guitarra Eléctrica Les Paul").textContent).toBe("Guitarra Eléctrica Les Paul");
    // El monto aparece en el precio unitario, en el subtotal y en el total pagado.
    expect(screen.getAllByText(/\$259\.980/).length).toBe(3);

    // Datos de entrega que vienen del servicio de despachos.
    expect(screen.getByText(/Despacho a domicilio/).textContent).toContain("Despacho a domicilio");
    expect(screen.getByText(/Silvio González/).textContent).toContain("Silvio González");
    expect(screen.getByText(/Viña del Mar, Valparaíso/).textContent).toContain("Viña del Mar");
    expect(screen.getByText(/Referencia: Casa azul/).textContent).toContain("Casa azul");
});

test("Prueba 23: un pedido sin despacho avisa que faltan los datos de entrega", async () => {
    servirGateway({ despacho: null });
    montar("12");

    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Compra realizada"));
    expect(screen.getByText("El pedido todavía no tiene datos de entrega.").textContent)
        .toBe("El pedido todavía no tiene datos de entrega.");
});

test("Prueba 24: un numero de pedido invalido o inexistente termina en 'Pedido no encontrado'", async () => {
    servirGateway();
    const invalido = montar("no-es-numero");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Pedido no encontrado"));
    invalido.unmount();

    // El servicio responde 404 para la boleta: no hay comprobante que mostrar.
    servirGateway({ estadoBoleta: 404 });
    montar("999");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Pedido no encontrado"));
    expect(screen.getByText(/No encontramos un pedido con ese número/)).toBeTruthy();
});
