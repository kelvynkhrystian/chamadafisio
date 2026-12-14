-- AlterTable: adiciona novos métodos de pagamento oficiais (InfinitePay e Pix Direto EMVCo)
ALTER TABLE `Payment`
  MODIFY COLUMN `method` ENUM(
    'ONLINE_SIMULATED',
    'IN_PERSON',
    'WHATSAPP_ARRANGED',
    'MERCADO_PAGO',
    'ASAAS',
    'PAGBANK',
    'INFINITEPAY',
    'PIX_DIRECT',
    'PIX',
    'CREDIT_CARD'
  ) NOT NULL DEFAULT 'ONLINE_SIMULATED';
