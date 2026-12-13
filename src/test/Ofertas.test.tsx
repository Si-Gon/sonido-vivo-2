//@vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Ofertas from "../Paginas/Ofertas";
import { catalogoDePrueba } from "./catalogoDePrueba";

function respuesta(datos: unknown, estado = 200) {
    return new Response(JSON.stringify(datos), { status: estado, headers: { "Content-Type": "application/json" } });
}

// Solo dos productos con descuento: el resto del catálogo no es oferta.
const conDescuento = catalogoDePrueba.filter((producto) => typeof producto.descuento === "number" && producto.descuento > 0);
const sinDescuento = catalogoDePrueba.map((producto) => ({ ...producto, descuento: null }));

test("Prueba 19: la pagina de ofertas cuenta solo los productos con descuento y los muestra en tarjetas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respuesta(catalogoDePrueba)));

    render(<MemoryRouter><Ofertas /></MemoryRouter>);

    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ofertas"));

    // El contador usa plural y coincide con la cantidad real de ofertas del catálogo.
    const contador = await screen.findByText(new RegExp(`^${conDescuento.length} productos? en oferta`, "i"));
    expect(contador.textContent).toBe(`${conDescuento.length} productos en oferta`);

    // Cada producto en oferta aparece con su tarjeta y el botón de agregar al carrito.
    for (const producto of conDescuento) {
        expect(screen.getAllByText(new RegExp(producto.nombre, "i")).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByRole("button", { name: /Agregar/i }).length).toBe(conDescuento.length);
});

test("Prueba 20: sin productos en oferta se muestra el aviso y no hay tarjetas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respuesta(sinDescuento)));

    render(<MemoryRouter><Ofertas /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText("No hay ofertas disponibles en este momento.")).toBeTruthy());
    expect(screen.getByText("0 productos en oferta").textContent).toBe("0 productos en oferta");
    expect(screen.queryByRole("button", { name: /Agregar/i })).toBeNull();
});

test("Prueba 21: si el servicio de catalogo falla, la pagina muestra el error en un alert", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => respuesta({ motivo: "servicio caido" }, 500)));

    render(<MemoryRouter><Ofertas /></MemoryRouter>);

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ofertas");
});
