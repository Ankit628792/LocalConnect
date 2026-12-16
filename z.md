$client = [System.Net.Sockets.TcpClient]::new()
$client.Connect("127.0.0.1", 8765)

$stream = $client.GetStream()
$reader = [System.IO.StreamReader]::new($stream)
$writer = [System.IO.StreamWriter]::new($stream)
$writer.AutoFlush = $true

# Read server greeting
$reader.ReadLine()

# Join the room
$writer.WriteLine('{"type":"join","roomId":"D6BDC69F"}')

# Read server response
$reader.ReadLine()

$client.Close()