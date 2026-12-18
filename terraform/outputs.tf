output "server_public_ip" {
  description = "Public IP of the EC2 server"
  value       = aws_instance.app.public_ip
}

output "app_url" {
  description = "Open this in a browser after running Ansible"
  value       = "http://${aws_instance.app.public_ip}:8080"
}

output "ssh_command" {
  value = "ssh -i ${var.private_key_path} ubuntu@${aws_instance.app.public_ip}"
}
