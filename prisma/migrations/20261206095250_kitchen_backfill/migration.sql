-- Mutfak ekranı öncesinde gönderilmiş siparişler mutfakta "Yeni" olarak birikmesin:
-- hepsi servis edilmiş sayılır. (Yeni enum değeri önceki migration commit edildikten sonra kullanılabilir.)
UPDATE "Order" SET "status" = 'SERVED', "servedAt" = "createdAt" WHERE "status" = 'SENT';
