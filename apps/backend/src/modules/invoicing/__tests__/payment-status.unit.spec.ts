import { paymentStatusFor } from "../service"

describe("invoice payment status", () => {
  it("is pending until money arrives", () => {
    expect(paymentStatusFor(0, 614.98)).toBe("PENDING")
  })

  it("is partial while a balance remains", () => {
    expect(paymentStatusFor(14.99, 614.98)).toBe("PARTIAL")
    expect(paymentStatusFor(614.97, 614.98)).toBe("PARTIAL")
  })

  it("is paid at the total, allowing for float rounding", () => {
    expect(paymentStatusFor(614.98, 614.98)).toBe("PAID")
    expect(paymentStatusFor(0.1 + 0.2, 0.3)).toBe("PAID")
    expect(paymentStatusFor(700, 614.98)).toBe("PAID")
  })

  it("is refunded once returns bring the total to zero", () => {
    expect(paymentStatusFor(0, 0)).toBe("REFUNDED")
  })
})
