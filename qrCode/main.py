import qrcode

# 你要跳转的网站
url = "http://43.136.132.98:8080/temp/"

# 创建二维码对象
qr = qrcode.QRCode(
    version=1,  # 二维码尺寸，1 最小
    error_correction=qrcode.constants.ERROR_CORRECT_H,  # 纠错等级，H 最高
    box_size=10,  # 每个小格子的像素大小
    border=4  # 边框大小
)

# 添加网址
qr.add_data(url)
qr.make(fit=True)

# 生成二维码图片
img = qr.make_image(fill_color="black", back_color="white")

# 保存图片
img.save("website_qrcode_omniaero.png")

print("二维码已生成：website_qrcode_omniaero.png")