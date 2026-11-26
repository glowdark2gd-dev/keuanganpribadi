export function calculatePaidInstallments(
  totalAmount: number,
  totalInstallments: number,
  payments: { amount: number }[]
) {
  if (totalAmount <= 0 || totalInstallments <= 0) return 0

  const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
  if (totalPaid >= totalAmount) return totalInstallments

  return Math.min(
    totalInstallments,
    Math.floor((totalPaid / totalAmount) * totalInstallments + 1e-9)
  )
}
