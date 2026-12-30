// 给 windows.txt 签名：java Sign.java <密钥库> <windows.txt>，口令在环境变量 KEY_PASS 里。sign.sh 会调用它。
// 签的内容要和 Program.cs 里 Updater.Install 查的一样。
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.util.*;

class Sign {
    public static void main(String[] args) throws Exception {
        char[] pass = System.getenv("KEY_PASS").toCharArray();
        KeyStore store = KeyStore.getInstance(Path.of(args[0]).toFile(), pass);
        List<String> line = Files.readString(Path.of(args[1])).lines().limit(4).toList(); // 签过的可以再签
        Signature s = Signature.getInstance("SHA256withECDSAinP1363Format");
        s.initSign((PrivateKey) store.getKey("babacom", pass));
        s.update(("BabaCom Windows\n" + line.get(0) + "\n" + line.get(2) + "\n" + line.get(3)).getBytes(StandardCharsets.UTF_8));
        Files.writeString(Path.of(args[1]), String.join("\n", line) + "\n" + Base64.getEncoder().encodeToString(s.sign()) + "\n");
    }
}
