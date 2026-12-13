//@vitest-environment jsdom
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PagoError from "../Paginas/PagoError";

test("Prueba 25: el error de pago muestra el motivo recibido y los accesos de salida", () => {
    render(
        <MemoryRouter initialEntries={[{ pathname: "/pago-error", state: { motivo: "La tarjeta fue rechazada por el banco." } }]}>
            <Routes><Route path="/pago-error" element={<PagoError />} /></Routes>
        </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("No se pudo completar el pago");
    const alerta = screen.getByRole("alert");
    expect(alerta.textContent).toContain("La compra no se realizó.");
    expect(alerta.textContent).toContain("La tarjeta fue rechazada por el banco.");
    expect(screen.getByText(/No se descontó dinero de tu cuenta/)).toBeTruthy();
    expect(screen.getByText("Volver al carrito").getAttribute("href")).toBe("/carrito");
    expect(screen.getByText("Ir al catálogo").getAttribute("href")).toBe("/catalogo");
    expect(screen.getByText("Contacto").getAttribute("href")).toBe("/contacto");
});

test("Prueba 26: sin motivo en el estado se usa el mensaje generico", () => {
    render(
        <MemoryRouter initialEntries={["/pago-error"]}>
            <Routes><Route path="/pago-error" element={<PagoError />} /></Routes>
        </MemoryRouter>
    );

    expect(screen.getByRole("alert").textContent)
        .toContain("Ocurrió un problema al procesar el pedido y el cobro no se efectuó.");
});
