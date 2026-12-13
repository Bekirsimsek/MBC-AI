# URBAN2053 · P2 fotoğraf sınıflandırması ve tavsiye güvenilirliği

13 Aralık 2026 · `p2/fix-photo-classification` · Başlangıç `main` commit’i `11145dd806c705c8b81d76818058e27e6ce3d456`

## Bağımsız inceleme sonrası düzeltme · 56c6366 üzerine

Önceki kurallar tek başına bildirilen ağacı ve kısa hasar ifadelerini tanıyordu. İncelemede verilen üç Gemini cümlesi, değiştirilmeden sahte sağlayıcı üzerinden denendi. Üçü de önceki kodda başarısız oldu.

| Gerçek model açıklaması | Beklenen ve doğrulanan sonuç |
| --- | --- |
| Sol tarafta eğimli yamaç üzerinde kuru otlar, çalılar ve ağaçlar bulunmaktadır. | Konum ve yüksek güven korunarak ağaçlar `tree`, kuru otlar ve çalılar `vegetation` oldu. Shared tüketicisinde iki liste de kontrol edildi. Dikim alanı eklenmedi. |
| Yol kenarında yürüme alanı bulunmadığından yaya geçişi kısıtlanmaktadır. | `Yaya Yolu Eksikliği` türündeki kayıt kaldırım gözlemine ve kanıtlı altyapı eksikliğine dönüştü. |
| Sol taraftaki kaldırımda eksik taşlar ve bozulmalar yürüme yolunu kısıtlamaktadır. | Kaldırım gözlemi ve onarım gereksinimi kaydedildi. Tür bilgisi verilmediğinden testte zorunlu `type` alanına boş metin kondu. |

Her iki engel örneği de `blocks_pedestrians: yes` ile sınandı. Açıklamalar kanıt olarak saklandı ve taşınabilir engel listesine girmedi. Kurallar tam cümle yapısını arar. Karma bitki listesi yalnız yüksek güvenli olumlu mevcut durum bildiriminde ayrılır. Olumsuzluk, soru, belirsizlik, düşük güven ve gelecekteki dikim ifadelerinden ağaç türetilmedi. Mevcut ağaç kaydı yinelenmedi. Direk ve tabela içeren karma engel açıklamaları korundu.

Altı yeni test eklendi. Bu doğrulama geçmiş model yanıtlarını yeniden çalıştırır. Yeni bir canlı Gemini isteği yapılmadı. Kalıpların dışındaki ifadeler ve aşağıdaki P3 bağımlılıkları hâlâ inceleme gerektirir.

## Sonuç

Fotoğraf yanıtında açıkça bildirilen nesne, altyapı eksikliği ve yüzey hasarı ayrıldı. Önerinin beyan ettiği kaynak ile dayanak etiketi arasındaki belirgin çelişkiler mevcut yeniden deneme akışına girdi. Kontroller sağlayıcı yanıtı üzerinde çalışır. Fotoğraf piksellerini bağımsız olarak doğrulamaz.

| Durum | Önce | Bu dalda |
| --- | --- | --- |
| Görünür ağaç | Yalnız `vegetation` olarak dönerse mevcut ağaç listesine girmiyordu. | İstem `tree` ve `vegetation` ayrımını açıklar. Orta veya yüksek güvenli, açık olumlu ağaç ifadesi aynı açıklama korunarak sınıflandırılır. Aynı açıklama zaten `tree` ise yinelenen bitki örtüsü kaydı çıkarılır. |
| Kaldırım veya yaya yolu yokluğu | Yürüyüşü engelleyen nesne sayılabiliyordu. | Tanınan açık yokluk ifadeleri gözlem ve kanıtlı altyapı sorunu olarak tutulur. Engel listesine girmez. Yokluktan genişlik türetilmez. |
| Kırık yüzey ve fiziksel engel | Bozuk zemin için taşıma önerisi çıkabiliyordu. | Açık hasar ifadesi onarım ihtiyacına bağlanır. Bozuk yüzeyde geçişi kapatan direk gibi nesneler korunur. |
| Riskli dikim alanı | Yalnız istemdeki uyarıya bağlıydı. | Yamaç, istinat duvarı veya elektrik hattı belirtilen adaylardan `planting` ve `tree_planting` çıkarılır. Diğer kullanımlar korunur, doğrulanamayan uygunluk `unknowns` içinde belirtilir. |
| Öneri ve kaynak | Herhangi bir genişlik varsa harita dayanağı kabul edilebiliyordu. | Harita kaynağı ayrıca aranır. Açık kaynak ifadesiyle çelişen etiket, hasarlı zemini taşıma talimatı ve bilinmeyen genişliğe dayalı doğrudan uygunluk hükmü yeniden denemeyi tetikler. |
| Dil ve ölçüler | Mevcut değer ve tasarım eşiği karışabiliyordu. | İki istem de Türkçe karakterlerle doğal anlatım ister. Kaldırım, binadan binaya genişlik ve gelecekteki hedef ayrı verilir. Fotoğraf tahmini ölçüm yerine geçmez. |

## Dosyalar ve işlem sırası

- `src/services/ai/index.ts` fotoğraf istemini ve doğrulama sırasını yönetir. Şema, katalog, kanıt kontrolü ve gerektiğinde mevcut temizleme adımından sonra sınıflandırma çalışır. Sonuç yine ortak şemadan geçer.
- `src/services/ai/photoClassification.ts` açıklamalardaki sınırlı, açık ifadeleri işler. Taşınan açıklama özgün kanıtı korur. Engel kaydında gözlem güveni olmadığı için yeni gözlem düşük güvenle sunulur.
- `src/services/ai/advice.ts` ortak `checkAdvice` kontrolünü ek çelişki kontrolleriyle tamamlar. İlk ret gerekçesi modele iletilir. Tekrar başarısız olduğunda etiketli `rules` yanıtı korunur.
- `src/__tests__/photoClassification.test.ts` 18 deterministik test içerir. `REPORT.md`, `TASKS.md` ve bu rapor P2 kaydını oluşturur.

Fotoğraf için 45 saniye, tavsiye için 30 saniyelik mevcut toplam süre ve en fazla bir yeniden deneme korunmuştur. Geçersiz fotoğraf şeması iki denemede de sürerse `AI_ANALYSIS_FAILED` döner. API, shared, istemci, katalog ve bağımlılıklar değişmedi.

## Doğrulama

İlk teslimde dokuz testten yedisi düzeltme öncesinde başarısız oldu. Kapsam genişletildikten sonra yeni testlerin tamamı geçti. Testler belirsiz ve olumsuz ifadeleri, fiziksel engelin korunmasını, yinelenen kanıtları, bilinmeyen ölçüyü, kaynak uyuşmazlığını, yeniden denemeyi ve geçersiz yanıtı da kapsıyor.

- `npm test` ile shared 259/259, server 253/253, client 194/194, toplam **706/706** geçti.
- `npm run typecheck`, `npm run build` ve `git diff --check` başarılı. Vite 500 kB üzerindeki istemci paketi için uyarı verdi.
- Yerel Express üzerinde sentetik PNG ve sahte sağlayıcıyla analiz oluşturma HTTP 201, fotoğraf gönderme HTTP 200 ve kaydı okuma HTTP 200 döndü. Geri okunan fotoğraf yanıtı gönderim sonucuyla aynıydı. İki altyapı sorunu, tek gerçek engel, ağaç sınıfı ve bilinmeyen genişlik doğrulandı.
- Gerçek Gemini veya Groq çağrısı yapılmadı. Gerçek sahadaki sınıflandırma başarısı ve dil kalitesi ölçülmedi. Canlı incelemede yalnız izinli, yüz ve plaka içermeyen fotoğraflarla aynı ayrımlar kontrol edilmeli.

## Kalan riskler ve P3 bağımlılıkları

1. **Yüksek** · `shared/src/designDecisions.ts:168–171` ve `shared/src/photoFacts.ts:25–27` yalnız `tree` kayıtlarına bakıyor. Modelin bir ağacı atlaması veya belirsiz bırakması, korunacak ağaç olmadığı anlamına gelmez. P3 eksik kanıtı açıkça belirsiz göstermeli.
2. **Yüksek** · `shared/src/streetDesign.ts:130–143` çıplak zemini dikimle, yürüyüşü kapatan engeli kaldırma veya taşımayla ilişkilendiriyor. Gerçek bir direğin taşınabilirliği ve dikim alanının güvenliği saha doğrulaması gerektirir. P3, sabit nesne ve onarım gereksinimini ayrı ele almalı.
3. **Yüksek** · `shared/src/advice.ts:150–156` içindeki sabit kurallar fotoğraf tahminini harita olarak etiketleyebilir ve `planting === null` iken dikim önerebilir. P3 bilinmeyen uygunluğu ayrı işlemeli. P2 mevcut hata dönüşünü korudu.
4. **Orta** · `shared/src/grounding.ts:132–136` ölçünün varlığını denetler. P2 kaynak metnini de kullanıyor. P3 yapılandırılmış ölçüm kaynağını tavsiye verisine taşırsa metin kalıplarına bağımlılık azaltılabilir.
5. **Orta** · Türkçe ifadelerin tüm varyasyonları yakalanamaz. Uzun veya karma anlatımlar, aynı nesne için farklı açıklamalar ve fiziksel konum eşleştirmesi kesinleştirilemez. Riskli konum adları ihtiyatlı biçimde filtrelendiğinden güvenli bir alan da elenebilir. İstem, modelin tüm Türkçe karakterleri doğru yazacağını garanti etmez.
